import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import {
    RECORD_TYPES,
    deleteRecord,
    getHealthProfile,
    getMyConsultations,
    getMyRecords,
    setRecordShared,
    updateHealthProfile,
    uploadRecord
} from "../services/recordService";
import { openRecordFile } from "../utils/openFile";
import { calculateAge, formatDate, formatFileSize, formatTime } from "../utils/dateTime";

import "../components/ui.css";
import "./Records.css";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const typeLabel = (value) =>
    RECORD_TYPES.find((type) => type.value === value)?.label || "Other";

const emptyUpload = {
    title: "",
    recordType: "lab_report",
    recordDate: "",
    description: "",
    shared: true
};


function MyRecords() {

    const { session } = useAuth();

    const [searchParams] = useSearchParams();

    const requestedTab = searchParams.get("tab");

    const [tab, setTab] = useState(
        ["reports", "notes", "health"].includes(requestedTab)
            ? requestedTab
            : "reports"
    );

    const [profile, setProfile] = useState(null);
    const [records, setRecords] = useState([]);
    const [consultations, setConsultations] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    // Upload form
    const [upload, setUpload] = useState(emptyUpload);
    const [file, setFile] = useState(null);
    const [fileInputKey, setFileInputKey] = useState(0);
    const [uploading, setUploading] = useState(false);

    // Health profile form
    const [healthForm, setHealthForm] = useState(null);
    const [savingHealth, setSavingHealth] = useState(false);


    const loadAll = useCallback(async () => {

        setLoading(true);
        setError("");

        try {
            const [profileData, recordData, consultationData] = await Promise.all([
                getHealthProfile(),
                getMyRecords(),
                getMyConsultations()
            ]);

            setProfile(profileData);
            setHealthForm(profileData ? { ...profileData } : null);
            setRecords(recordData);
            setConsultations(consultationData);

        } catch (err) {
            setError(err.message);

        } finally {
            setLoading(false);
        }

    }, []);

    useEffect(() => {
        loadAll();
    }, [loadAll]);


    const showMessage = (text) => {
        setMessage(text);
        setError("");
    };

    const showError = (text) => {
        setError(text);
        setMessage("");
    };


    // -----------------------------------------
    // Reports
    // -----------------------------------------

    const handleUpload = async (event) => {

        event.preventDefault();

        if (!profile) {
            showError("Your patient profile is not ready yet. Please try again later.");
            return;
        }

        setUploading(true);

        try {
            await uploadRecord({
                file,
                authId: session.user.id,
                patientId: profile.id,
                ...upload
            });

            setUpload(emptyUpload);
            setFile(null);
            setFileInputKey((key) => key + 1);

            setRecords(await getMyRecords());
            showMessage("Report uploaded.");

        } catch (err) {
            showError(err.message);

        } finally {
            setUploading(false);
        }
    };

    const handleOpen = async (record) => {

        try {
            await openRecordFile(record.file_path);
        } catch (err) {
            showError(err.message);
        }
    };

    const handleToggleShared = async (record) => {

        try {
            await setRecordShared(record.id, !record.shared);

            setRecords((current) =>
                current.map((item) =>
                    item.id === record.id
                        ? { ...item, shared: !item.shared }
                        : item
                )
            );

            showMessage(
                record.shared
                    ? "This report is now private."
                    : "This report can now be seen by doctors you have appointments with."
            );

        } catch (err) {
            showError(err.message);
        }
    };

    const handleDelete = async (record) => {

        if (!window.confirm(`Delete "${record.title}"? This cannot be undone.`)) {
            return;
        }

        try {
            await deleteRecord(record);
            setRecords((current) => current.filter((item) => item.id !== record.id));
            showMessage("Report deleted.");

        } catch (err) {
            showError(err.message);
        }
    };


    // -----------------------------------------
    // Health profile
    // -----------------------------------------

    const handleHealthChange = (field, value) => {
        setHealthForm((current) => ({ ...current, [field]: value }));
    };

    const handleSaveHealth = async (event) => {

        event.preventDefault();
        setSavingHealth(true);

        try {
            const saved = await updateHealthProfile(profile.id, healthForm);
            setProfile(saved);
            setHealthForm({ ...saved });
            showMessage("Health profile saved.");

        } catch (err) {
            showError(err.message);

        } finally {
            setSavingHealth(false);
        }
    };


    // -----------------------------------------
    // Render
    // -----------------------------------------

    if (loading) {
        return <p className="ui-status">Loading your records...</p>;
    }

    const age = profile ? calculateAge(profile.date_of_birth) : null;

    return (
        <div className="ui-container">

            <h1 className="ui-title">My medical records</h1>

            <p className="ui-subtitle">
                Keep your reports and health details in one place. Doctors and hospitals
                you have booked appointments with can view what you share.
            </p>

            {message && <p className="ui-alert ui-alert-success">{message}</p>}
            {error && <p className="ui-alert ui-alert-error">{error}</p>}

            <div className="ui-tabs">
                <button
                    type="button"
                    className={tab === "reports" ? "ui-tab ui-tab-active" : "ui-tab"}
                    onClick={() => setTab("reports")}
                >
                    Reports ({records.length})
                </button>

                <button
                    type="button"
                    className={tab === "notes" ? "ui-tab ui-tab-active" : "ui-tab"}
                    onClick={() => setTab("notes")}
                >
                    Doctor notes ({consultations.length})
                </button>

                <button
                    type="button"
                    className={tab === "health" ? "ui-tab ui-tab-active" : "ui-tab"}
                    onClick={() => setTab("health")}
                >
                    Health profile
                </button>
            </div>


            {/* ---------------- REPORTS ---------------- */}
            {tab === "reports" && (
                <div className="rc-stack">

                    <section className="ui-card">

                        <h2>Upload a report</h2>

                        <form onSubmit={handleUpload}>

                            <div className="ui-form-grid">

                                <div className="ui-field ui-field-wide">
                                    <label htmlFor="rc-file">File (PDF, JPG, PNG or WebP, up to 10 MB)</label>
                                    <input
                                        key={fileInputKey}
                                        id="rc-file"
                                        type="file"
                                        accept=".pdf,image/jpeg,image/png,image/webp"
                                        onChange={(event) => setFile(event.target.files[0] || null)}
                                    />
                                </div>

                                <div className="ui-field">
                                    <label htmlFor="rc-title">Title</label>
                                    <input
                                        id="rc-title"
                                        type="text"
                                        maxLength={150}
                                        placeholder="e.g. Blood test, March 2026"
                                        value={upload.title}
                                        onChange={(event) =>
                                            setUpload({ ...upload, title: event.target.value })
                                        }
                                    />
                                </div>

                                <div className="ui-field">
                                    <label htmlFor="rc-type">Type</label>
                                    <select
                                        id="rc-type"
                                        value={upload.recordType}
                                        onChange={(event) =>
                                            setUpload({ ...upload, recordType: event.target.value })
                                        }
                                    >
                                        {RECORD_TYPES.map((type) => (
                                            <option key={type.value} value={type.value}>
                                                {type.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="ui-field">
                                    <label htmlFor="rc-date">Report date (optional)</label>
                                    <input
                                        id="rc-date"
                                        type="date"
                                        value={upload.recordDate}
                                        onChange={(event) =>
                                            setUpload({ ...upload, recordDate: event.target.value })
                                        }
                                    />
                                </div>

                                <div className="ui-field">
                                    <label htmlFor="rc-description">Notes (optional)</label>
                                    <input
                                        id="rc-description"
                                        type="text"
                                        maxLength={300}
                                        value={upload.description}
                                        onChange={(event) =>
                                            setUpload({ ...upload, description: event.target.value })
                                        }
                                    />
                                </div>

                                <label className="ui-checkbox ui-field-wide">
                                    <input
                                        type="checkbox"
                                        checked={upload.shared}
                                        onChange={(event) =>
                                            setUpload({ ...upload, shared: event.target.checked })
                                        }
                                    />
                                    <span>
                                        Let doctors and hospitals I have an appointment with view this report.
                                        You can change this later.
                                    </span>
                                </label>

                            </div>

                            <div className="ui-actions">
                                <button
                                    type="submit"
                                    className="ui-btn ui-btn-primary"
                                    disabled={uploading || !file}
                                >
                                    {uploading ? "Uploading..." : "Upload report"}
                                </button>
                            </div>

                        </form>

                    </section>


                    <section className="ui-card">

                        <h2>Your reports</h2>

                        {records.length === 0 ? (
                            <p className="ui-muted">
                                You have not uploaded any reports yet.
                            </p>
                        ) : (
                            <div className="rc-list">

                                {records.map((record) => (
                                    <article className="rc-item" key={record.id}>

                                        <div className="rc-item-main">

                                            <h3>{record.title}</h3>

                                            <p className="ui-muted">
                                                {typeLabel(record.record_type)}
                                                {record.record_date
                                                    ? ` • ${formatDate(record.record_date)}`
                                                    : ""}
                                                {record.file_size
                                                    ? ` • ${formatFileSize(record.file_size)}`
                                                    : ""}
                                            </p>

                                            {record.description && (
                                                <p className="rc-description">{record.description}</p>
                                            )}

                                            <span
                                                className={
                                                    record.shared
                                                        ? "ui-badge ui-badge-shared"
                                                        : "ui-badge ui-badge-private"
                                                }
                                            >
                                                {record.shared ? "Shared with your doctors" : "Private"}
                                            </span>

                                        </div>

                                        <div className="rc-item-actions">

                                            <button
                                                type="button"
                                                className="ui-btn ui-btn-primary"
                                                onClick={() => handleOpen(record)}
                                            >
                                                View
                                            </button>

                                            <button
                                                type="button"
                                                className="ui-btn ui-btn-outline"
                                                onClick={() => handleToggleShared(record)}
                                            >
                                                {record.shared ? "Make private" : "Share"}
                                            </button>

                                            <button
                                                type="button"
                                                className="ui-btn ui-btn-danger"
                                                onClick={() => handleDelete(record)}
                                            >
                                                Delete
                                            </button>

                                        </div>

                                    </article>
                                ))}

                            </div>
                        )}

                    </section>

                </div>
            )}


            {/* ---------------- DOCTOR NOTES ---------------- */}
            {tab === "notes" && (
                <section className="ui-card">

                    <h2>Doctor notes and prescriptions</h2>

                    {consultations.length === 0 ? (
                        <p className="ui-muted">
                            After a consultation, your doctor&apos;s notes and
                            prescription will appear here.{" "}
                            <Link to="/hospitals">Find a doctor</Link>
                        </p>
                    ) : (
                        <div className="rc-list">

                            {consultations.map((consultation) => (
                                <article className="rc-note" key={consultation.id}>

                                    <h3>
                                        {consultation.doctor_name}
                                        {consultation.specialization
                                            ? ` • ${consultation.specialization}`
                                            : ""}
                                    </h3>

                                    <p className="ui-muted">
                                        {formatDate(consultation.appointment_date)} at{" "}
                                        {formatTime(consultation.start_time)} •{" "}
                                        {consultation.hospital_name}
                                    </p>

                                    {consultation.diagnosis && (
                                        <div className="rc-note-block">
                                            <strong>Diagnosis</strong>
                                            <p>{consultation.diagnosis}</p>
                                        </div>
                                    )}

                                    {consultation.notes && (
                                        <div className="rc-note-block">
                                            <strong>Notes</strong>
                                            <p>{consultation.notes}</p>
                                        </div>
                                    )}

                                    {consultation.prescription && (
                                        <div className="rc-note-block">
                                            <strong>Prescription</strong>
                                            <p>{consultation.prescription}</p>
                                        </div>
                                    )}

                                    {consultation.follow_up_date && (
                                        <p className="rc-followup">
                                            Follow-up on {formatDate(consultation.follow_up_date)}
                                        </p>
                                    )}

                                </article>
                            ))}

                        </div>
                    )}

                </section>
            )}


            {/* ---------------- HEALTH PROFILE ---------------- */}
            {tab === "health" && (
                <section className="ui-card">

                    <h2>Health profile</h2>

                    {!healthForm ? (
                        <p className="ui-muted">
                            Your patient profile could not be found. Please log out and
                            log in again.
                        </p>
                    ) : (
                        <form onSubmit={handleSaveHealth}>

                            <p className="ui-muted rc-health-note">
                                This helps doctors treat you safely. It is visible to doctors
                                and hospitals you have booked appointments with.
                                {age !== null ? ` Your age: ${age}.` : ""}
                            </p>

                            <div className="ui-form-grid">

                                <div className="ui-field">
                                    <label htmlFor="hp-dob">Date of birth</label>
                                    <input
                                        id="hp-dob"
                                        type="date"
                                        value={healthForm.date_of_birth || ""}
                                        onChange={(event) =>
                                            handleHealthChange("date_of_birth", event.target.value)
                                        }
                                    />
                                </div>

                                <div className="ui-field">
                                    <label htmlFor="hp-gender">Gender</label>
                                    <select
                                        id="hp-gender"
                                        value={healthForm.gender || ""}
                                        onChange={(event) =>
                                            handleHealthChange("gender", event.target.value)
                                        }
                                    >
                                        <option value="">Select</option>
                                        <option value="Male">Male</option>
                                        <option value="Female">Female</option>
                                        <option value="Other">Other</option>
                                    </select>
                                </div>

                                <div className="ui-field">
                                    <label htmlFor="hp-blood">Blood group</label>
                                    <select
                                        id="hp-blood"
                                        value={healthForm.blood_group || ""}
                                        onChange={(event) =>
                                            handleHealthChange("blood_group", event.target.value)
                                        }
                                    >
                                        <option value="">Select</option>
                                        {BLOOD_GROUPS.map((group) => (
                                            <option key={group} value={group}>
                                                {group}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="ui-field">
                                    <label htmlFor="hp-address">Address</label>
                                    <input
                                        id="hp-address"
                                        type="text"
                                        maxLength={250}
                                        value={healthForm.address || ""}
                                        onChange={(event) =>
                                            handleHealthChange("address", event.target.value)
                                        }
                                    />
                                </div>

                                <div className="ui-field ui-field-wide">
                                    <label htmlFor="hp-allergies">Allergies</label>
                                    <textarea
                                        id="hp-allergies"
                                        rows={2}
                                        maxLength={500}
                                        placeholder="e.g. Penicillin, peanuts. Leave empty if none."
                                        value={healthForm.allergies || ""}
                                        onChange={(event) =>
                                            handleHealthChange("allergies", event.target.value)
                                        }
                                    />
                                </div>

                                <div className="ui-field ui-field-wide">
                                    <label htmlFor="hp-conditions">Ongoing conditions</label>
                                    <textarea
                                        id="hp-conditions"
                                        rows={2}
                                        maxLength={500}
                                        placeholder="e.g. Diabetes, high blood pressure, asthma."
                                        value={healthForm.chronic_conditions || ""}
                                        onChange={(event) =>
                                            handleHealthChange("chronic_conditions", event.target.value)
                                        }
                                    />
                                </div>

                                <div className="ui-field">
                                    <label htmlFor="hp-ec-name">Emergency contact name</label>
                                    <input
                                        id="hp-ec-name"
                                        type="text"
                                        maxLength={100}
                                        value={healthForm.emergency_contact_name || ""}
                                        onChange={(event) =>
                                            handleHealthChange("emergency_contact_name", event.target.value)
                                        }
                                    />
                                </div>

                                <div className="ui-field">
                                    <label htmlFor="hp-ec-phone">Emergency contact phone</label>
                                    <input
                                        id="hp-ec-phone"
                                        type="tel"
                                        maxLength={20}
                                        value={healthForm.emergency_contact_phone || ""}
                                        onChange={(event) =>
                                            handleHealthChange("emergency_contact_phone", event.target.value)
                                        }
                                    />
                                </div>

                            </div>

                            <div className="ui-actions">
                                <button
                                    type="submit"
                                    className="ui-btn ui-btn-primary"
                                    disabled={savingHealth}
                                >
                                    {savingHealth ? "Saving..." : "Save health profile"}
                                </button>
                            </div>

                        </form>
                    )}

                </section>
            )}

        </div>
    );
}

export default MyRecords;
