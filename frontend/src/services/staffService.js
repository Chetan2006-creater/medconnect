import { supabase } from "./supabase";

// ============================================
// APPOINTMENTS (doctor: their own, admin: their hospital)
// ============================================

export const getStaffAppointments = async () => {

    const { data, error } = await supabase
        .from("staff_appointments")
        .select("*")
        .order("appointment_date", { ascending: true })
        .order("start_time", { ascending: true });

    if (error) {
        console.error("Staff appointments error:", error);
        throw new Error("Could not load appointments.");
    }

    return data || [];
};

export const getStaffAppointment = async (appointmentId) => {

    const { data, error } = await supabase
        .from("staff_appointments")
        .select("*")
        .eq("id", appointmentId)
        .maybeSingle();

    if (error) {
        console.error("Staff appointment error:", error);
        throw new Error("Could not load the appointment.");
    }

    return data;
};

export const updateAppointmentStatus = async (
    appointmentId,
    status,
    meetingLink
) => {

    const { data, error } = await supabase.rpc("update_appointment_status", {
        p_appointment_id: appointmentId,
        p_status: status,
        p_meeting_link: meetingLink || null
    });

    if (error) {
        console.error("Update status error:", error);
        throw new Error(error.message || "Could not update the appointment.");
    }

    return data;
};


// ============================================
// PATIENT INFORMATION
// The database only returns data the person is allowed to see
// ============================================

export const getPatientProfile = async (patientId) => {

    const { data, error } = await supabase
        .from("staff_patient_profiles")
        .select("*")
        .eq("patient_id", patientId)
        .maybeSingle();

    if (error) {
        console.error("Patient profile error:", error);
        throw new Error("Could not load the patient.");
    }

    return data; // null when there is no access
};

export const getPatientRecords = async (patientId) => {

    const { data, error } = await supabase
        .from("medical_records")
        .select("*")
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Patient records error:", error);
        throw new Error("Could not load the patient's reports.");
    }

    return data || [];
};

export const getPatientConsultations = async (patientId) => {

    const { data, error } = await supabase
        .from("staff_consultations")
        .select("*")
        .eq("patient_id", patientId)
        .order("appointment_date", { ascending: false });

    if (error) {
        console.error("Patient consultations error:", error);
        throw new Error("Could not load previous consultations.");
    }

    return data || [];
};


// ============================================
// CONSULTATION NOTES (assigned doctor only)
// ============================================

export const saveConsultation = async ({
    appointmentId,
    diagnosis,
    notes,
    prescription,
    followUpDate,
    markCompleted
}) => {

    const { data, error } = await supabase.rpc("save_consultation", {
        p_appointment_id: appointmentId,
        p_diagnosis: diagnosis || "",
        p_notes: notes || "",
        p_prescription: prescription || "",
        p_follow_up_date: followUpDate || null,
        p_mark_completed: markCompleted
    });

    if (error) {
        console.error("Save consultation error:", error);
        throw new Error(error.message || "Could not save the notes.");
    }

    return data;
};
