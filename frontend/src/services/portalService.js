import { supabase } from "./supabase";

const API_URL =
    import.meta.env.VITE_API_URL || "http://localhost:5000/api";


// One place for every call to the staff API
const request = async (path, { method = "GET", body, auth = true } = {}) => {

    const headers = { "Content-Type": "application/json" };

    if (auth) {
        const { data } = await supabase.auth.getSession();

        if (data.session) {
            headers.Authorization = `Bearer ${data.session.access_token}`;
        }
    }

    let response;

    try {
        response = await fetch(`${API_URL}${path}`, {
            method,
            headers,
            body: body ? JSON.stringify(body) : undefined
        });
    } catch {
        throw new Error(
            "Could not reach the server. Check your connection and try again."
        );
    }

    let result = {};

    try {
        result = await response.json();
    } catch {
        // Not JSON; handled below
    }

    if (!response.ok || result.success === false) {
        const error = new Error(result.message || "Something went wrong. Please try again.");
        error.code = result.code;
        error.status = response.status;
        throw error;
    }

    return result.data;
};


// ============================================
// SESSION
// ============================================

// portal: "doctor" | "hospital"
export const portalLogin = async (username, password, portal) => {

    const data = await request("/staff/login", {
        method: "POST",
        body: { username, password, portal },
        auth: false
    });

    const { error } = await supabase.auth.setSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token
    });

    if (error) {
        throw new Error("Could not start your session. Please try again.");
    }

    return data;
};

export const portalLogout = () => supabase.auth.signOut();

// The logged-in staff member's own account (null for patients)
export const getMyStaffAccount = async () => {

    const { data, error } = await supabase
        .from("my_staff_account")
        .select("*")
        .maybeSingle();

    if (error) {
        console.error("Staff account error:", error);
        return null;
    }

    return data;
};

export const changeCredentials = (fields) =>
    request("/staff/change-credentials", { method: "POST", body: fields });


// ============================================
// HOSPITAL: doctors
// ============================================

export const getHospitalOptions = () => request("/staff/hospital/options");

export const getHospitalDoctors = () => request("/staff/hospital/doctors");

export const createDoctor = (doctor) =>
    request("/staff/hospital/doctors", { method: "POST", body: doctor });

export const updateDoctor = (doctorId, doctor) =>
    request(`/staff/hospital/doctors/${doctorId}`, { method: "PATCH", body: doctor });

export const resetDoctorPassword = (doctorId, newPassword) =>
    request(`/staff/hospital/doctors/${doctorId}/reset-password`, {
        method: "POST",
        body: { newPassword }
    });

export const setDoctorActive = (doctorId, active) =>
    request(`/staff/hospital/doctors/${doctorId}/set-active`, {
        method: "POST",
        body: { active }
    });

export const createDoctorLogin = (doctorId, username, password) =>
    request(`/staff/hospital/doctors/${doctorId}/create-login`, {
        method: "POST",
        body: { username, password }
    });


// ============================================
// HELPERS
// ============================================

// Readable temporary password with at least one letter and one number
export const generateTempPassword = (length = 12) => {

    const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
    const digits = "23456789";
    const all = letters + digits;

    const random = (max) => {
        const values = new Uint32Array(1);
        crypto.getRandomValues(values);
        return values[0] % max;
    };

    const chars = [letters[random(letters.length)], digits[random(digits.length)]];

    while (chars.length < length) {
        chars.push(all[random(all.length)]);
    }

    for (let i = chars.length - 1; i > 0; i -= 1) {
        const j = random(i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }

    return chars.join("");
};
