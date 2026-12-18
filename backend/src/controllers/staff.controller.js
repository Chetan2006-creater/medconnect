const { supabaseAdmin: admin, createAuthClient } = require("../config/supabaseAdmin");
const {
    createAuthAccount,
    deleteAuthAccount
} = require("../services/staffAccounts.service");
const {
    isUuid,
    normalizeUsername,
    validateUsername,
    validatePassword,
    validateAvailability
} = require("../utils/staffValidation");


const send = (res, status, body) => res.status(status).json(body);

const fail = (res, status, message, code) =>
    send(res, status, { success: false, message, ...(code ? { code } : {}) });

const serverError = (res, label, error) => {
    console.error(`${label}:`, error?.message || error);
    return fail(res, 500, "Something went wrong. Please try again.");
};

const notConfigured = (res) =>
    fail(res, 503, "The staff portal is not set up on the server yet.");


// =====================================================
// LOGIN  (POST /api/staff/login)
// body: { username, password, portal: "doctor" | "hospital" }
// The browser never sees the private email behind an account.
// =====================================================

const login = async (req, res) => {
    try {

        if (!admin) {
            return notConfigured(res);
        }

        const username = normalizeUsername(req.body?.username);
        const password = req.body?.password;
        const portal = req.body?.portal;

        if (
            !username ||
            typeof password !== "string" ||
            password.length === 0 ||
            password.length > 200 ||
            !["doctor", "hospital"].includes(portal)
        ) {
            return fail(res, 400, "Enter your user ID and password.");
        }

        // The same answer for every kind of failure, so nobody can
        // learn which user IDs exist
        const invalid = () => fail(res, 401, "Invalid user ID or password.");

        const wantedType = portal === "doctor" ? "doctor" : "hospital_admin";

        const { data: account, error } = await admin
            .from("staff_accounts")
            .select("user_id, internal_email, account_type, is_active")
            .eq("username", username)
            .maybeSingle();

        if (error) {
            return serverError(res, "Staff login lookup", error);
        }

        if (!account || !account.is_active || account.account_type !== wantedType) {
            return invalid();
        }

        const { data, error: signInError } = await createAuthClient()
            .auth.signInWithPassword({
                email: account.internal_email,
                password
            });

        if (signInError || !data?.session) {
            return invalid();
        }

        await admin
            .from("staff_accounts")
            .update({ last_login_at: new Date().toISOString() })
            .eq("user_id", account.user_id);

        return send(res, 200, {
            success: true,
            data: {
                access_token: data.session.access_token,
                refresh_token: data.session.refresh_token,
                account_type: account.account_type
            }
        });

    } catch (error) {
        return serverError(res, "Staff login", error);
    }
};


// =====================================================
// CHANGE USER ID / PASSWORD  (POST /api/staff/change-credentials)
// body: { currentPassword, newUsername?, newPassword? }
// Used after the first login (required) and any time later.
// =====================================================

const changeCredentials = async (req, res) => {
    try {

        const currentPassword = req.body?.currentPassword;
        const newPassword = req.body?.newPassword;
        const requestedUsername = normalizeUsername(req.body?.newUsername);

        if (typeof currentPassword !== "string" || currentPassword.length === 0) {
            return fail(res, 400, "Enter your current password.");
        }

        const { data: account, error } = await admin
            .from("staff_accounts")
            .select("internal_email, username")
            .eq("user_id", req.staff.userId)
            .maybeSingle();

        if (error || !account) {
            return serverError(res, "Change credentials lookup", error);
        }

        const wantsPassword = typeof newPassword === "string" && newPassword.length > 0;
        const wantsUsername =
            requestedUsername !== "" && requestedUsername !== account.username;

        if (req.staff.mustChange && !wantsPassword) {
            return fail(res, 400, "Please choose a new password to continue.");
        }

        if (!wantsPassword && !wantsUsername) {
            return fail(res, 400, "Enter a new user ID or a new password.");
        }

        // Prove it is really them
        const { data: check, error: checkError } = await createAuthClient()
            .auth.signInWithPassword({
                email: account.internal_email,
                password: currentPassword
            });

        if (checkError || !check?.session) {
            return fail(res, 401, "Your current password is not correct.");
        }

        if (wantsPassword) {

            const passwordProblem = validatePassword(newPassword);

            if (passwordProblem) {
                return fail(res, 400, passwordProblem);
            }

            if (newPassword === currentPassword) {
                return fail(res, 400, "Your new password must be different from the current one.");
            }
        }

        if (wantsUsername) {

            const usernameProblem = validateUsername(requestedUsername);

            if (usernameProblem) {
                return fail(res, 400, usernameProblem);
            }

            const { data: taken } = await admin
                .from("staff_accounts")
                .select("user_id")
                .eq("username", requestedUsername)
                .maybeSingle();

            if (taken) {
                return fail(res, 409, "That user ID is already taken. Please choose another.");
            }

            const { error: usernameError } = await admin
                .from("staff_accounts")
                .update({ username: requestedUsername })
                .eq("user_id", req.staff.userId);

            if (usernameError) {
                if (usernameError.code === "23505") {
                    return fail(res, 409, "That user ID is already taken. Please choose another.");
                }

                return serverError(res, "Change username", usernameError);
            }
        }

        if (wantsPassword) {

            const { error: passwordError } = await admin.auth.admin.updateUserById(
                req.staff.authId,
                { password: newPassword }
            );

            if (passwordError) {

                // Put the user ID back so nothing is half-changed
                if (wantsUsername) {
                    await admin
                        .from("staff_accounts")
                        .update({ username: account.username })
                        .eq("user_id", req.staff.userId);
                }

                return serverError(res, "Change password", passwordError);
            }

            await admin
                .from("staff_accounts")
                .update({ must_change_credentials: false })
                .eq("user_id", req.staff.userId);
        }

        return send(res, 200, {
            success: true,
            data: { username: wantsUsername ? requestedUsername : account.username }
        });

    } catch (error) {
        return serverError(res, "Change credentials", error);
    }
};


// =====================================================
// HOSPITAL: shared helpers
// =====================================================

const MAX_TEXT = { name: 100, qualification: 150, bio: 1000 };
const PHONE_REGEX = /^[0-9+()\-\s]{7,20}$/;

// The doctor must work at the logged-in hospital
const getDoctorAtHospital = async (doctorId, hospitalId) => {

    if (!isUuid(doctorId)) {
        return null;
    }

    const { data: link } = await admin
        .from("doctor_hospitals")
        .select("doctor_id, is_active")
        .eq("doctor_id", doctorId)
        .eq("hospital_id", hospitalId)
        .maybeSingle();

    if (!link) {
        return null;
    }

    const { data: doctor } = await admin
        .from("doctors")
        .select("id, user_id, users(auth_id, full_name)")
        .eq("id", doctorId)
        .maybeSingle();

    if (!doctor) {
        return null;
    }

    const userInfo = Array.isArray(doctor.users) ? doctor.users[0] : doctor.users;

    return {
        doctorId: doctor.id,
        userId: doctor.user_id,
        authId: userInfo?.auth_id || null,
        fullName: userInfo?.full_name || "",
        isActive: link.is_active
    };
};

// Finds a specialization by name or creates it
const resolveSpecialization = async (specializationId, newName) => {

    if (specializationId) {

        if (!isUuid(specializationId)) {
            return { error: "Choose a valid specialization." };
        }

        const { data } = await admin
            .from("specializations")
            .select("id")
            .eq("id", specializationId)
            .maybeSingle();

        return data ? { id: data.id } : { error: "That specialization does not exist." };
    }

    const name = typeof newName === "string" ? newName.trim() : "";

    if (name.length < 2 || name.length > 60) {
        return { error: "Choose a specialization." };
    }

    const { data: existing } = await admin
        .from("specializations")
        .select("id")
        .ilike("name", name)
        .maybeSingle();

    if (existing) {
        return { id: existing.id };
    }

    const { data: created, error } = await admin
        .from("specializations")
        .insert({ name })
        .select("id")
        .maybeSingle();

    return created
        ? { id: created.id }
        : { error: error?.message || "Could not add the specialization." };
};

// Checks the doctor form and returns clean values
const parseDoctorInput = (body, { availabilityRequired }) => {

    const text = (value, max) =>
        typeof value === "string" ? value.trim().slice(0, max) : "";

    const fullName = text(body.fullName, MAX_TEXT.name);

    if (fullName.length < 2) {
        return { error: "Enter the doctor's full name." };
    }

    const phone = text(body.phone, 20);

    if (phone && !PHONE_REGEX.test(phone)) {
        return { error: "Enter a valid phone number." };
    }

    const experienceYears = Number(body.experienceYears);

    if (!Number.isInteger(experienceYears) || experienceYears < 0 || experienceYears > 70) {
        return { error: "Experience must be a whole number between 0 and 70." };
    }

    const consultationFee = Number(body.consultationFee);

    if (!Number.isFinite(consultationFee) || consultationFee < 0 || consultationFee > 100000) {
        return { error: "Consultation fee must be between 0 and 100000." };
    }

    const departmentId = body.departmentId || null;

    if (departmentId && !isUuid(departmentId)) {
        return { error: "Choose a valid department." };
    }

    let availability = null;

    if (body.availability !== undefined || availabilityRequired) {

        const checked = validateAvailability(body.availability);

        if (checked.error) {
            return { error: checked.error };
        }

        availability = checked.value;
    }

    return {
        value: {
            fullName,
            phone,
            specializationId: body.specializationId || null,
            newSpecialization: body.newSpecialization,
            departmentId,
            qualification: text(body.qualification, MAX_TEXT.qualification),
            experienceYears,
            consultationFee,
            bio: text(body.bio, MAX_TEXT.bio),
            onlineConsultation: body.onlineConsultation === true,
            availability
        }
    };
};

const checkNewLogin = async (usernameInput, password) => {

    const username = normalizeUsername(usernameInput);

    const usernameProblem = validateUsername(username);

    if (usernameProblem) {
        return { error: usernameProblem, status: 400 };
    }

    const passwordProblem = validatePassword(password);

    if (passwordProblem) {
        return { error: passwordProblem, status: 400 };
    }

    const { data: taken } = await admin
        .from("staff_accounts")
        .select("user_id")
        .eq("username", username)
        .maybeSingle();

    if (taken) {
        return { error: "That user ID is already taken. Please choose another.", status: 409 };
    }

    return { username };
};

const rpcFailure = (res, label, error) => {

    if (error?.code === "23505") {
        return fail(res, 409, "That user ID is already taken. Please choose another.");
    }

    // Our own checks inside the database use code P0001 / P0002
    if (error?.code === "P0001" || error?.code === "P0002") {
        return fail(res, 400, error.message);
    }

    return serverError(res, label, error);
};


// =====================================================
// HOSPITAL: form options  (GET /api/staff/hospital/options)
// =====================================================

const getOptions = async (req, res) => {
    try {

        const hospitalId = req.staff.hospitalId;

        const [hospital, specializations, links] = await Promise.all([
            admin.from("hospitals").select("id, name").eq("id", hospitalId).maybeSingle(),
            admin.from("specializations").select("id, name").order("name"),
            admin
                .from("hospital_departments")
                .select("departments(id, name)")
                .eq("hospital_id", hospitalId)
        ]);

        const departments = (links.data || [])
            .map((link) =>
                Array.isArray(link.departments) ? link.departments[0] : link.departments
            )
            .filter(Boolean)
            .sort((a, b) => a.name.localeCompare(b.name));

        return send(res, 200, {
            success: true,
            data: {
                hospital: hospital.data,
                specializations: specializations.data || [],
                departments
            }
        });

    } catch (error) {
        return serverError(res, "Hospital options", error);
    }
};


// =====================================================
// HOSPITAL: list doctors  (GET /api/staff/hospital/doctors)
// =====================================================

const listDoctors = async (req, res) => {
    try {

        const hospitalId = req.staff.hospitalId;

        const { data: links, error } = await admin
            .from("doctor_hospitals")
            .select("doctor_id, department_id, is_active")
            .eq("hospital_id", hospitalId);

        if (error) {
            return serverError(res, "List doctors", error);
        }

        if (!links || links.length === 0) {
            return send(res, 200, { success: true, data: [] });
        }

        const doctorIds = links.map((link) => link.doctor_id);
        const departmentIds = [
            ...new Set(links.map((link) => link.department_id).filter(Boolean))
        ];

        const [doctorsResult, specializationsResult, departmentsResult, availabilityResult] =
            await Promise.all([
                admin
                    .from("doctors")
                    .select(
                        "id, user_id, specialization_id, qualification, experience_years, " +
                        "consultation_fee, bio, online_consultation_available, users(full_name, phone)"
                    )
                    .in("id", doctorIds),
                admin.from("specializations").select("id, name"),
                departmentIds.length
                    ? admin.from("departments").select("id, name").in("id", departmentIds)
                    : Promise.resolve({ data: [] }),
                admin
                    .from("doctor_availability")
                    .select("doctor_id, day_of_week, start_time, end_time")
                    .eq("hospital_id", hospitalId)
                    .in("doctor_id", doctorIds)
                    .order("day_of_week")
                    .order("start_time")
            ]);

        const doctors = doctorsResult.data || [];
        const userIds = doctors.map((doctor) => doctor.user_id);

        const { data: accounts } = await admin
            .from("staff_accounts")
            .select("user_id, username, must_change_credentials, is_active, last_login_at")
            .in("user_id", userIds);

        const specializationName = new Map(
            (specializationsResult.data || []).map((item) => [item.id, item.name])
        );
        const departmentName = new Map(
            (departmentsResult.data || []).map((item) => [item.id, item.name])
        );
        const accountByUser = new Map(
            (accounts || []).map((item) => [item.user_id, item])
        );
        const linkByDoctor = new Map(links.map((link) => [link.doctor_id, link]));

        const result = doctors
            .map((doctor) => {

                const userInfo = Array.isArray(doctor.users) ? doctor.users[0] : doctor.users;
                const link = linkByDoctor.get(doctor.id);
                const account = accountByUser.get(doctor.user_id);

                return {
                    id: doctor.id,
                    full_name: userInfo?.full_name || "",
                    phone: userInfo?.phone || "",
                    specialization_id: doctor.specialization_id,
                    specialization: specializationName.get(doctor.specialization_id) || "",
                    department_id: link?.department_id || null,
                    department: departmentName.get(link?.department_id) || "",
                    qualification: doctor.qualification || "",
                    experience_years: doctor.experience_years,
                    consultation_fee: Number(doctor.consultation_fee),
                    bio: doctor.bio || "",
                    online_consultation_available: doctor.online_consultation_available,
                    is_active: link?.is_active ?? true,
                    login: account
                        ? {
                            username: account.username,
                            must_change_credentials: account.must_change_credentials,
                            last_login_at: account.last_login_at
                        }
                        : null,
                    availability: (availabilityResult.data || [])
                        .filter((slot) => slot.doctor_id === doctor.id)
                        .map((slot) => ({
                            day: slot.day_of_week,
                            start: slot.start_time.slice(0, 5),
                            end: slot.end_time.slice(0, 5)
                        }))
                };
            })
            .sort((a, b) => a.full_name.localeCompare(b.full_name));

        return send(res, 200, { success: true, data: result });

    } catch (error) {
        return serverError(res, "List doctors", error);
    }
};


// =====================================================
// HOSPITAL: add a doctor  (POST /api/staff/hospital/doctors)
// The hospital chooses the doctor's user ID and a first password.
// The doctor must change that password at their first login.
// =====================================================

const createDoctor = async (req, res) => {
    try {

        const body = req.body || {};

        const parsed = parseDoctorInput(body, { availabilityRequired: true });

        if (parsed.error) {
            return fail(res, 400, parsed.error);
        }

        const input = parsed.value;

        const login = await checkNewLogin(body.username, body.password);

        if (login.error) {
            return fail(res, login.status, login.error);
        }

        const specialization = await resolveSpecialization(
            input.specializationId,
            input.newSpecialization
        );

        if (specialization.error) {
            return fail(res, 400, specialization.error);
        }

        let account;

        try {
            account = await createAuthAccount({
                type: "doctor",
                fullName: input.fullName,
                phone: input.phone,
                password: body.password
            });
        } catch (error) {
            return serverError(res, "Create doctor login", error);
        }

        const { data: doctorId, error } = await admin.rpc("staff_create_doctor", {
            p_auth_id: account.authId,
            p_hospital_id: req.staff.hospitalId,
            p_full_name: input.fullName,
            p_phone: input.phone,
            p_specialization_id: specialization.id,
            p_department_id: input.departmentId,
            p_qualification: input.qualification,
            p_experience: input.experienceYears,
            p_fee: input.consultationFee,
            p_bio: input.bio,
            p_online: input.onlineConsultation,
            p_availability: input.availability,
            p_username: login.username,
            p_internal_email: account.internalEmail,
            p_created_by: req.staff.userId
        });

        if (error) {
            await deleteAuthAccount(account.authId);
            return rpcFailure(res, "Create doctor", error);
        }

        return send(res, 201, {
            success: true,
            data: { id: doctorId, username: login.username }
        });

    } catch (error) {
        return serverError(res, "Create doctor", error);
    }
};


// =====================================================
// HOSPITAL: edit a doctor  (PATCH /api/staff/hospital/doctors/:doctorId)
// =====================================================

const updateDoctor = async (req, res) => {
    try {

        const doctor = await getDoctorAtHospital(req.params.doctorId, req.staff.hospitalId);

        if (!doctor) {
            return fail(res, 404, "Doctor not found at your hospital.");
        }

        const parsed = parseDoctorInput(req.body || {}, { availabilityRequired: false });

        if (parsed.error) {
            return fail(res, 400, parsed.error);
        }

        const input = parsed.value;

        const specialization = await resolveSpecialization(
            input.specializationId,
            input.newSpecialization
        );

        if (specialization.error) {
            return fail(res, 400, specialization.error);
        }

        const { error } = await admin.rpc("staff_update_doctor", {
            p_hospital_id: req.staff.hospitalId,
            p_doctor_id: doctor.doctorId,
            p_full_name: input.fullName,
            p_phone: input.phone,
            p_specialization_id: specialization.id,
            p_department_id: input.departmentId,
            p_qualification: input.qualification,
            p_experience: input.experienceYears,
            p_fee: input.consultationFee,
            p_bio: input.bio,
            p_online: input.onlineConsultation,
            p_availability: input.availability
        });

        if (error) {
            return rpcFailure(res, "Update doctor", error);
        }

        return send(res, 200, { success: true });

    } catch (error) {
        return serverError(res, "Update doctor", error);
    }
};


// =====================================================
// HOSPITAL: new temporary password
// (POST /api/staff/hospital/doctors/:doctorId/reset-password)
// body: { newPassword }   The doctor must change it at next login.
// =====================================================

const resetDoctorPassword = async (req, res) => {
    try {

        const doctor = await getDoctorAtHospital(req.params.doctorId, req.staff.hospitalId);

        if (!doctor) {
            return fail(res, 404, "Doctor not found at your hospital.");
        }

        const newPassword = req.body?.newPassword;
        const passwordProblem = validatePassword(newPassword);

        if (passwordProblem) {
            return fail(res, 400, passwordProblem);
        }

        const { data: account } = await admin
            .from("staff_accounts")
            .select("user_id")
            .eq("user_id", doctor.userId)
            .maybeSingle();

        if (!account || !doctor.authId) {
            return fail(res, 400, "This doctor has no login yet. Create a login first.");
        }

        const { error } = await admin.auth.admin.updateUserById(doctor.authId, {
            password: newPassword
        });

        if (error) {
            return serverError(res, "Reset doctor password", error);
        }

        await admin
            .from("staff_accounts")
            .update({ must_change_credentials: true })
            .eq("user_id", doctor.userId);

        return send(res, 200, { success: true });

    } catch (error) {
        return serverError(res, "Reset doctor password", error);
    }
};


// =====================================================
// HOSPITAL: activate or deactivate a doctor
// (POST /api/staff/hospital/doctors/:doctorId/set-active)
// body: { active: boolean }
// A deactivated doctor disappears for patients and cannot log in.
// =====================================================

const setDoctorActive = async (req, res) => {
    try {

        const doctor = await getDoctorAtHospital(req.params.doctorId, req.staff.hospitalId);

        if (!doctor) {
            return fail(res, 404, "Doctor not found at your hospital.");
        }

        if (typeof req.body?.active !== "boolean") {
            return fail(res, 400, "Say whether the doctor should be active.");
        }

        const active = req.body.active;

        const { error } = await admin
            .from("doctor_hospitals")
            .update({ is_active: active })
            .eq("doctor_id", doctor.doctorId)
            .eq("hospital_id", req.staff.hospitalId);

        if (error) {
            return serverError(res, "Set doctor active", error);
        }

        await admin
            .from("staff_accounts")
            .update({ is_active: active })
            .eq("user_id", doctor.userId);

        return send(res, 200, { success: true, data: { active } });

    } catch (error) {
        return serverError(res, "Set doctor active", error);
    }
};


// =====================================================
// HOSPITAL: give an existing doctor a login
// (POST /api/staff/hospital/doctors/:doctorId/create-login)
// body: { username, password }
// For doctors that already exist (for example the demo dataset).
// =====================================================

const createDoctorLogin = async (req, res) => {
    try {

        const doctor = await getDoctorAtHospital(req.params.doctorId, req.staff.hospitalId);

        if (!doctor) {
            return fail(res, 404, "Doctor not found at your hospital.");
        }

        const { data: existing } = await admin
            .from("staff_accounts")
            .select("user_id")
            .eq("user_id", doctor.userId)
            .maybeSingle();

        if (existing) {
            return fail(res, 409, "This doctor already has a login.");
        }

        const login = await checkNewLogin(req.body?.username, req.body?.password);

        if (login.error) {
            return fail(res, login.status, login.error);
        }

        let account;

        try {
            account = await createAuthAccount({
                type: "doctor",
                fullName: doctor.fullName || "Doctor",
                phone: "",
                password: req.body.password
            });
        } catch (error) {
            return serverError(res, "Create doctor login", error);
        }

        const { error } = await admin.rpc("staff_attach_login_to_doctor", {
            p_doctor_id: doctor.doctorId,
            p_hospital_id: req.staff.hospitalId,
            p_auth_id: account.authId,
            p_username: login.username,
            p_internal_email: account.internalEmail,
            p_created_by: req.staff.userId
        });

        if (error) {
            await deleteAuthAccount(account.authId);
            return rpcFailure(res, "Attach doctor login", error);
        }

        return send(res, 201, { success: true, data: { username: login.username } });

    } catch (error) {
        return serverError(res, "Create doctor login", error);
    }
};


module.exports = {
    login,
    changeCredentials,
    getOptions,
    listDoctors,
    createDoctor,
    updateDoctor,
    resetDoctorPassword,
    setDoctorActive,
    createDoctorLogin
};
