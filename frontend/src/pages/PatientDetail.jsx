import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import { RECORD_TYPES } from "../services/recordService";
import {
    getPatientConsultations,
    getPatientProfile,
    getPatientRecords,
    getStaffAppointment,
    saveConsultation
} from "../services/staffService";
import { openRecordFile } from "../utils/openFile";
import {
    calculateAge,
    formatDate,
    formatFileSize,
    formatTime,
    getIndiaNow
} from "../utils/dateTime";

import "../components/ui.css";
import "./Staff.css";

const typeLabel = (value) =>
    RECORD_TYPES.find((type) => type.value === value)?.label || "Other";

const emptyForm = {
    diagnosis: "",
    notes: "",
    prescription: "",
    followUpDate: "",
    markCompleted: true
};


function PatientDetail() {

    const { patientId } = useParams();
    const [searchParams] = useSearchParams();
    const appointmentId = searchParams.get("appointment");

    const { user } = useAuth();
    const isDoctor = user?.role === "doctor";
    const backLink = isDoctor ? "/portal/doctor" : "/portal/hospital/appointments";

    const [profile, setProfile] = useState(null);
    const [appointment, setAppointment] = useState(null);
    const [records, setRecords] = useState([]);
    const [consultations, setConsultations] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const [form, setForm] = useState(emptyForm);
    const [saving, setSaving] = useState(false);


    const load = useCallback(async () => {

        try {
            const [profileData, recordData, consultationData, appointmentData] =
                await Promise.all([
                    getPatientProfile(patientId),
                    getPatientRecords(patientId),
                    getPatientConsultations(patientId),
                    appointmentId ? getStaffAppointment(appointmentId) : Promise.resolve(null)
                ]);

            setProfile(profileData);
            setRecords(recordData);
            setConsultations(consultationData);
            // Ignore an appointment id in the URL that belongs to someone else
            setAppointment(
                appointmentData && appointmentData.patient_id === patientId
                    ? appointmentData
                    : null
            );

            // Pre-fill the form with notes already saved for this appointment
            const existing = consultationData.find(
                (item) => item.appointment_id === appointmentId
            );

            if (existing) {
                setForm({
                    diagnosis: existing.diagnosis || "",
                    notes: existing.notes || "",
                    prescription: existing.prescription || "",
                    followUpDate: existing.follow_up_date || "",
                    markCompleted: false
                });
            }

            setError("");

        } catch (err) {
            setError(err.message);

        } finally {
            setLoading(false);
        }

    }, [patientId, appointmentId]);

    useEffect(() => {
        load();
    }, [load]);


    const handleOpen = async (record) => {

        try {
            await openRecordFile(record.file_path);
        } catch (err) {
            setError(err.message);
        }
    };

    const handleSave = async (event) => {

        event.preventDefault();

        setSaving(true);
        setError("");
        setMessage("");

        try {
            await saveConsultation({
                appointmentId,
                diagnosis: form.diagnosis,
                notes: form.notes,
                prescription: form.prescription,
                followUpDate: form.followUpDate,
                markCompleted: form.markCompleted
            });

            setMessage("Consultation notes saved.");
            await load();

        } catch (err) {
            setError(err.message);

        } finally {
            setSaving(false);
        }
    };


    if (loading) {
        return <p className="ui-status">Loading patient...</p>;
    }

    if (!profile) {
        return (
            <div className="ui-container">

                <p className="ui-alert ui-alert-error">
                    {error ||
                        "You do not have access to this patient. You can view a patient only while they have an active appointment with you or your hospital."}
                </p>

                <Link to={backLink} className="ui-btn ui-btn-outline">
                    ← Back to dashboard
                </Link>

            </div>
        );
    }

    const age = calculateAge(profile.date_of_birth);
    const today = getIndiaNow().date;

    const canWriteNotes =
        isDoctor &&
        appointment &&
        ["pending", "confirmed", "completed"].includes(appointment.status) &&
        appointment.appointment_date <= today;

    const canComplete =
        appointment && ["pending", "confirmed"].includes(appointment.status);


    return (
        <div className="ui-container">

            <Link to={backLink} className="st-back">
                ← Back to dashboard
            </Link>

            {message && <p className="ui-alert ui-alert-success">{message}</p>}
            {error && <p className="ui-alert ui-alert-error">{error}</p>}


            {/* Patient */}
            <section className="ui-card st-section">

                <div className="st-patient-head">

                    <div>
                        <h1 className="ui-title">{profile.full_name}</h1>

                        <p className="ui-muted">
                            {[
                                age !== null ? `${age} years` : null,
                                profile.gender,
                                profile.blood_group ? `Blood group ${profile.blood_group}` : null
                            ].filter(Boolean).join(" • ") || "Basic details not provided"}
                        </p>
                    </div>

                    {appointment && (
                        <div className="st-appt-box">
                            <strong>This appointment</strong>
                            <span>
                                {formatDate(appointment.appointment_date)} at{" "}
                                {formatTime(appointment.start_time)}
                            </span>
                            <span className={`ui-badge ui-badge-${appointment.status}`}>
                                {appointment.status.replace("_", " ")}
                            </span>
                        </div>
                    )}

                </div>

                <dl className="st-facts">

                    <div>
                        <dt>Phone</dt>
                        <dd>
                            {profile.phone
                                ? <a href={`tel:${profile.phone}`}>{profile.phone}</a>
                                : "Not provided"}
                        </dd>
                    </div>

                    <div>
                        <dt>Email</dt>
                        <dd>{profile.email}</dd>
                    </div>

                    <div>
                        <dt>Address</dt>
                        <dd>{profile.address || "Not provided"}</dd>
                    </div>

                    <div>
                        <dt>Emergency contact</dt>
                        <dd>
                            {profile.emergency_contact_name
                                ? `${profile.emergency_contact_name}${profile.emergency_contact_phone ? ` (${profile.emergency_contact_phone})` : ""}`
                                : "Not provided"}
                        </dd>
                    </div>

                    <div className="st-fact-alert">
                        <dt>Allergies</dt>
                        <dd>{profile.allergies || "None reported"}</dd>
                    </div>

                    <div>
                        <dt>Ongoing conditions</dt>
                        <dd>{profile.chronic_conditions || "None reported"}</dd>
                    </div>

                </dl>

                {appointment?.reason && (
                    <p className="st-reason">
                        <strong>Reason for this visit:</strong> {appointment.reason}
                    </p>
                )}

            </section>


            {/* Notes form (assigned doctor only) */}
            {isDoctor && appointment && (
                <section className="ui-card st-section">

                    <h2>Consultation notes</h2>

                    {!canWriteNotes ? (
                        <p className="ui-muted">
                            {["cancelled", "no_show"].includes(appointment.status)
                                ? "Notes cannot be added to a cancelled or missed appointment."
                                : "Notes can be added on the day of the appointment."}
                        </p>
                    ) : (
                        <form onSubmit={handleSave}>

                            <div className="ui-form-grid">

                                <div className="ui-field ui-field-wide">
                                    <label htmlFor="cn-diagnosis">Diagnosis</label>
                                    <textarea
                                        id="cn-diagnosis"
                                        rows={2}
                                        maxLength={3000}
                                        value={form.diagnosis}
                                        onChange={(event) =>
                                            setForm({ ...form, diagnosis: event.target.value })
                                        }
                                    />
                                </div>

                                <div className="ui-field ui-field-wide">
                                    <label htmlFor="cn-notes">Notes</label>
                                    <textarea
                                        id="cn-notes"
                                        rows={4}
                                        maxLength={5000}
                                        value={form.notes}
                                        onChange={(event) =>
                                            setForm({ ...form, notes: event.target.value })
                                        }
                                    />
                                </div>

                                <div className="ui-field ui-field-wide">
                                    <label htmlFor="cn-prescription">Prescription</label>
                                    <textarea
                                        id="cn-prescription"
                                        rows={4}
                                        maxLength={5000}
                                        placeholder="Medicines, dosage and instructions"
                                        value={form.prescription}
                                        onChange={(event) =>
                                            setForm({ ...form, prescription: event.target.value })
                                        }
                                    />
                                </div>

                                <div className="ui-field">
                                    <label htmlFor="cn-follow">Follow-up date (optional)</label>
                                    <input
                                        id="cn-follow"
                                        type="date"
                                        min={today}
                                        value={form.followUpDate}
                                        onChange={(event) =>
                                            setForm({ ...form, followUpDate: event.target.value })
                                        }
                                    />
                                </div>

                                {canComplete && (
                                    <label className="ui-checkbox st-complete">
                                        <input
                                            type="checkbox"
                                            checked={form.markCompleted}
                                            onChange={(event) =>
                                                setForm({ ...form, markCompleted: event.target.checked })
                                            }
                                        />
                                        <span>Mark this appointment as completed</span>
                                    </label>
                                )}

                            </div>

                            <div className="ui-actions">
                                <button
                                    type="submit"
                                    className="ui-btn ui-btn-primary"
                                    disabled={saving}
                                >
                                    {saving ? "Saving..." : "Save notes"}
                                </button>
                            </div>

                        </form>
                    )}

                </section>
            )}


            {/* Reports */}
            <section className="ui-card st-section">

                <h2>Patient reports ({records.length})</h2>

                <p className="ui-muted st-note">
                    You see only the reports this patient has chosen to share.
                </p>

                {records.length === 0 ? (
                    <p className="ui-muted">No shared reports.</p>
                ) : (
                    <div className="st-records">

                        {records.map((record) => (
                            <div className="st-record" key={record.id}>

                                <div>
                                    <strong>{record.title}</strong>

                                    <p className="ui-muted">
                                        {typeLabel(record.record_type)}
                                        {record.record_date ? ` • ${formatDate(record.record_date)}` : ""}
                                        {record.file_size ? ` • ${formatFileSize(record.file_size)}` : ""}
                                    </p>

                                    {record.description && (
                                        <p className="st-record-desc">{record.description}</p>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    className="ui-btn ui-btn-primary"
                                    onClick={() => handleOpen(record)}
                                >
                                    View
                                </button>

                            </div>
                        ))}

                    </div>
                )}

            </section>


            {/* Previous consultations */}
            <section className="ui-card st-section">

                <h2>Previous consultations ({consultations.length})</h2>

                {consultations.length === 0 ? (
                    <p className="ui-muted">No earlier consultation notes.</p>
                ) : (
                    <div className="st-records">

                        {consultations.map((consultation) => (
                            <div className="st-consult" key={consultation.id}>

                                <strong>
                                    {formatDate(consultation.appointment_date)} •{" "}
                                    {consultation.doctor_name}
                                </strong>

                                <p className="ui-muted">{consultation.hospital_name}</p>

                                {consultation.diagnosis && (
                                    <p><b>Diagnosis:</b> {consultation.diagnosis}</p>
                                )}

                                {consultation.notes && (
                                    <p><b>Notes:</b> {consultation.notes}</p>
                                )}

                                {consultation.prescription && (
                                    <p><b>Prescription:</b> {consultation.prescription}</p>
                                )}

                            </div>
                        ))}

                    </div>
                )}

            </section>

        </div>
    );
}

export default PatientDetail;
