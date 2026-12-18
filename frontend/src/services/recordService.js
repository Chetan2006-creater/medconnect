import { supabase } from "./supabase";

const BUCKET = "medical-reports";

export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB (also enforced by the bucket)

export const ALLOWED_FILE_TYPES = [
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp"
];

export const RECORD_TYPES = [
    { value: "lab_report", label: "Lab report" },
    { value: "prescription", label: "Prescription" },
    { value: "imaging", label: "X-ray / scan" },
    { value: "discharge_summary", label: "Discharge summary" },
    { value: "vaccination", label: "Vaccination record" },
    { value: "other", label: "Other" }
];

const emptyToNull = (value) => {
    if (value === null || value === undefined) {
        return null;
    }

    const trimmed = String(value).trim();
    return trimmed === "" ? null : trimmed;
};


// ============================================
// HEALTH PROFILE (patients table, own row)
// ============================================

export const getHealthProfile = async () => {

    const { data, error } = await supabase
        .from("patients")
        .select(
            "id, date_of_birth, gender, blood_group, address, " +
            "emergency_contact_name, emergency_contact_phone, " +
            "allergies, chronic_conditions"
        )
        .maybeSingle();

    if (error) {
        console.error("Health profile error:", error);
        throw new Error("Could not load your health profile.");
    }

    return data;
};

export const updateHealthProfile = async (patientId, fields) => {

    const payload = {
        date_of_birth: emptyToNull(fields.date_of_birth),
        gender: emptyToNull(fields.gender),
        blood_group: emptyToNull(fields.blood_group),
        address: emptyToNull(fields.address),
        emergency_contact_name: emptyToNull(fields.emergency_contact_name),
        emergency_contact_phone: emptyToNull(fields.emergency_contact_phone),
        allergies: emptyToNull(fields.allergies),
        chronic_conditions: emptyToNull(fields.chronic_conditions)
    };

    const { data, error } = await supabase
        .from("patients")
        .update(payload)
        .eq("id", patientId)
        .select()
        .maybeSingle();

    if (error || !data) {
        console.error("Update health profile error:", error);
        throw new Error("Could not save your health profile.");
    }

    return data;
};


// ============================================
// REPORTS
// ============================================

export const getMyRecords = async () => {

    const { data, error } = await supabase
        .from("medical_records")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Get records error:", error);
        throw new Error("Could not load your records.");
    }

    return data || [];
};

export const uploadRecord = async ({
    file,
    authId,
    patientId,
    title,
    recordType,
    recordDate,
    description,
    shared
}) => {

    if (!file) {
        throw new Error("Please choose a file.");
    }

    if (!ALLOWED_FILE_TYPES.includes(file.type)) {
        throw new Error("Only PDF, JPG, PNG or WebP files are allowed.");
    }

    if (file.size > MAX_FILE_SIZE) {
        throw new Error("The file is too large. The limit is 10 MB.");
    }

    if (!title || !title.trim()) {
        throw new Error("Please give the report a title.");
    }

    // Folder = the user's auth id, which the storage policies check
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
    const filePath = `${authId}/${crypto.randomUUID()}-${safeName}`;

    const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(filePath, file, { contentType: file.type, upsert: false });

    if (uploadError) {
        console.error("Upload error:", uploadError);
        throw new Error("Could not upload the file. Please try again.");
    }

    const { data, error } = await supabase
        .from("medical_records")
        .insert({
            patient_id: patientId,
            title: title.trim(),
            record_type: recordType,
            record_date: emptyToNull(recordDate),
            description: emptyToNull(description),
            file_path: filePath,
            file_name: file.name,
            file_type: file.type,
            file_size: file.size,
            shared
        })
        .select()
        .maybeSingle();

    if (error || !data) {
        console.error("Save record error:", error);

        // Do not leave an orphan file behind
        await supabase.storage.from(BUCKET).remove([filePath]);

        throw new Error("Could not save the report. Please try again.");
    }

    return data;
};

export const setRecordShared = async (recordId, shared) => {

    const { data, error } = await supabase
        .from("medical_records")
        .update({ shared })
        .eq("id", recordId)
        .select("id")
        .maybeSingle();

    if (error || !data) {
        console.error("Update sharing error:", error);
        throw new Error("Could not change the sharing setting.");
    }
};

export const deleteRecord = async (record) => {

    // Row first: if the file removal fails, the leftover file is invisible
    const { error } = await supabase
        .from("medical_records")
        .delete()
        .eq("id", record.id);

    if (error) {
        console.error("Delete record error:", error);
        throw new Error("Could not delete the report.");
    }

    const { error: storageError } = await supabase.storage
        .from(BUCKET)
        .remove([record.file_path]);

    if (storageError) {
        console.error("Delete file error:", storageError);
    }
};

// Short-lived link to open a private file (also used by doctors/admins)
export const getSignedFileUrl = async (filePath) => {

    const { data, error } = await supabase.storage
        .from(BUCKET)
        .createSignedUrl(filePath, 120);

    if (error || !data?.signedUrl) {
        console.error("Signed URL error:", error);
        throw new Error("Could not open this file.");
    }

    return data.signedUrl;
};


// ============================================
// DOCTOR NOTES AND PRESCRIPTIONS (read-only for patients)
// ============================================

export const getMyConsultations = async () => {

    const { data, error } = await supabase
        .from("my_consultations")
        .select("*")
        .order("appointment_date", { ascending: false });

    if (error) {
        console.error("Get consultations error:", error);
        throw new Error("Could not load your doctor notes.");
    }

    return data || [];
};
