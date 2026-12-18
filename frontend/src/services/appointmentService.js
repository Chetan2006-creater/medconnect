import { supabase } from "./supabase";


// ============================================
// BOOKED SLOTS FOR A DOCTOR ON A DATE
// Returns an array of "HH:MM" start times
// ============================================

export const getBookedSlots = async (doctorId, date) => {

    const { data, error } = await supabase.rpc("get_booked_slots", {
        p_doctor_id: doctorId,
        p_date: date
    });

    if (error) {
        console.error("Get booked slots error:", error);
        throw new Error("Could not load available times.");
    }

    return (data || []).map((row) => row.start_time.slice(0, 5));
};


// ============================================
// BOOK AN APPOINTMENT
// All validation happens in the database function
// ============================================

export const bookAppointment = async ({
    doctorId,
    hospitalId,
    date,
    startTime,
    mode,
    reason
}) => {

    const { data, error } = await supabase.rpc("book_appointment", {
        p_doctor_id: doctorId,
        p_hospital_id: hospitalId,
        p_date: date,
        p_start_time: startTime,
        p_mode: mode,
        p_reason: reason || null
    });

    if (error) {
        console.error("Book appointment error:", error);
        throw new Error(error.message || "Could not book the appointment.");
    }

    return data;
};


// ============================================
// MY APPOINTMENTS (logged-in patient)
// ============================================

export const getMyAppointments = async () => {

    const { data, error } = await supabase
        .from("my_appointments")
        .select("*")
        .order("appointment_date", { ascending: true })
        .order("start_time", { ascending: true });

    if (error) {
        console.error("Get appointments error:", error);
        throw new Error("Could not load your appointments.");
    }

    return data || [];
};


// ============================================
// CANCEL AN APPOINTMENT
// ============================================

export const cancelAppointment = async (appointmentId) => {

    const { data, error } = await supabase
        .from("appointments")
        .update({ status: "cancelled" })
        .eq("id", appointmentId)
        .select("id")
        .maybeSingle();

    if (error) {
        console.error("Cancel appointment error:", error);
        throw new Error("Could not cancel the appointment.");
    }

    // RLS hides rows that are not cancellable, so no row means no change
    if (!data) {
        throw new Error("This appointment can no longer be cancelled.");
    }
};
