import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import {
    createDoctor,
    generateTempPassword,
    getHospitalDoctors,
    getHospitalOptions,
    updateDoctor
} from "../../services/portalService";

import "../../components/ui.css";
import "./Portal.css";

// Shown Monday first
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// Every half hour: "00:00" ... "23:30"
const TIMES = Array.from({ length: 48 }, (_, index) => {
    const hours = String(Math.floor(index / 2)).padStart(2, "0");
    return `${hours}:${index % 2 === 0 ? "00" : "30"}`;
});

const PRESETS = [
    { label: "Mon–Fri mornings", days: [1, 2, 3, 4, 5], start: "09:00", end: "13:00" },
    { label: "Mon–Fri afternoons", days: [1, 2, 3, 4, 5], start: "14:00", end: "18:00" },
    { label: "Mon–Sat 10:00–14:00", days: [1, 2, 3, 4, 5, 6], start: "10:00", end: "14:00" }
];

const OTHER = "__other__";

const suggestUsername = (name) => {

    const cleaned = name
        .toLowerCase()
        .replace(/^dr\.?\s*/, "")
        .replace(/[^a-z0-9\s]/g, "")
        .trim()
        .split(/\s+/)
        .join(".");

    return cleaned ? `dr.${cleaned}`.slice(0, 30) : "";
};

const emptyForm = {
    fullName: "",
    phone: "",
    specializationId: "",
    newSpecialization: "",
    departmentId: "",
    qualification: "",
    experienceYears: "5",
    consultationFee: "500",
    bio: "",
    onlineConsultation: true,
    availability: [{ day: 1, start: "09:00", end: "13:00" }]
};


function DoctorForm() {

    const { doctorId } = useParams();
    const navigate = useNavigate();

    const editing = Boolean(doctorId);

    const [options, setOptions] = useState({ specializations: [], departments: [] });
    const [form, setForm] = useState(emptyForm);

    // Login (new doctors only)
    const [username, setUsername] = useState("");
    const [usernameTouched, setUsernameTouched] = useState(false);
    const [password, setPassword] = useState(() => generateTempPassword());

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [created, setCreated] = useState(null);


    useEffect(() => {

        let cancelled = false;

        const load = async () => {

            try {
                const [optionData, doctors] = await Promise.all([
                    getHospitalOptions(),
                    editing ? getHospitalDoctors() : Promise.resolve([])
                ]);

                if (cancelled) {
                    return;
                }

                setOptions(optionData);

                if (editing) {

                    const doctor = doctors.find((item) => item.id === doctorId);

                    if (!doctor) {
                        setError("Doctor not found at your hospital.");
                    } else {
                        setForm({
                            fullName: doctor.full_name,
                            phone: doctor.phone,
                            specializationId: doctor.specialization_id || "",
                            newSpecialization: "",
                            departmentId: doctor.department_id || "",
                            qualification: doctor.qualification,
                            experienceYears: String(doctor.experience_years ?? 0),
                            consultationFee: String(doctor.consultation_fee ?? 0),
                            bio: doctor.bio,
                            onlineConsultation: doctor.online_consultation_available,
                            availability: doctor.availability
                        });
                    }
                }

            } catch (err) {
                if (!cancelled) {
                    setError(err.message);
                }

            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        load();

        return () => {
            cancelled = true;
        };

    }, [doctorId, editing]);


    const setField = (field, value) => {
        setForm((current) => ({ ...current, [field]: value }));
    };

    const handleNameChange = (value) => {

        setField("fullName", value);

        if (!editing && !usernameTouched) {
            setUsername(suggestUsername(value));
        }
    };


    // ---------------- availability editor ----------------

    const updateWindow = (index, field, value) => {
        setField(
            "availability",
            form.availability.map((item, position) =>
                position === index
                    ? { ...item, [field]: field === "day" ? Number(value) : value }
                    : item
            )
        );
    };

    const removeWindow = (index) => {
        setField("availability", form.availability.filter((_, position) => position !== index));
    };

    const addWindow = () => {
        setField("availability", [...form.availability, { day: 1, start: "09:00", end: "13:00" }]);
    };

    const applyPreset = (preset) => {
        setField(
            "availability",
            preset.days.map((day) => ({ day, start: preset.start, end: preset.end }))
        );
    };


    // ---------------- submit ----------------

    const buildPayload = () => ({
        fullName: form.fullName,
        phone: form.phone,
        specializationId: form.specializationId === OTHER ? null : form.specializationId || null,
        newSpecialization: form.specializationId === OTHER ? form.newSpecialization : "",
        departmentId: form.departmentId || null,
        qualification: form.qualification,
        experienceYears: Number(form.experienceYears),
        consultationFee: Number(form.consultationFee),
        bio: form.bio,
        onlineConsultation: form.onlineConsultation,
        availability: form.availability
    });

    const handleSubmit = async (event) => {

        event.preventDefault();

        setSaving(true);
        setError("");

        try {
            if (editing) {
                await updateDoctor(doctorId, buildPayload());
                navigate("/portal/hospital", { replace: true });
                return;
            }

            const result = await createDoctor({
                ...buildPayload(),
                username: username.trim(),
                password
            });

            setCreated({ name: form.fullName, username: result.username, password });

        } catch (err) {
            setError(err.message);
            window.scrollTo({ top: 0, behavior: "smooth" });

        } finally {
            setSaving(false);
        }
    };

    const addAnother = () => {
        setForm(emptyForm);
        setUsername("");
        setUsernameTouched(false);
        setPassword(generateTempPassword());
        setCreated(null);
    };


    if (loading) {
        return <p className="ui-status">Loading...</p>;
    }

    // ---------------- success screen (new doctor) ----------------

    if (created) {
        return (
            <div className="ui-container pt-narrow">

                <div className="ui-card">

                    <h1 className="ui-title">Doctor added ✓</h1>

                    <p className="ui-subtitle">
                        {created.name} is now listed for patients. Give them these details:
                    </p>

                    <div className="pt-credentials">
                        <div><span>User ID</span><code>{created.username}</code></div>
                        <div><span>Temporary password</span><code>{created.password}</code></div>
                    </div>

                    <p className="ui-muted">
                        The doctor logs in at <strong>/portal</strong> on the Doctor tab and is asked to
                        choose their own password (and can change the user ID). This password is not
                        shown again, so note it down now.
                    </p>

                    <div className="ui-actions">
                        <Link to="/portal/hospital" className="ui-btn ui-btn-primary">
                            Back to doctors
                        </Link>

                        <button type="button" className="ui-btn ui-btn-outline" onClick={addAnother}>
                            Add another doctor
                        </button>
                    </div>

                </div>

            </div>
        );
    }


    return (
        <div className="ui-container pt-narrow">

            <Link to="/portal/hospital" className="pt-back">← Back to doctors</Link>

            <h1 className="ui-title">{editing ? "Edit doctor" : "Add a doctor"}</h1>

            <p className="ui-subtitle">
                {editing
                    ? "Changes appear to patients straight away."
                    : "Add the doctor's details and give them a user ID and a temporary password."}
            </p>

            {error && <p className="ui-alert ui-alert-error">{error}</p>}

            <form onSubmit={handleSubmit} className="pt-form">

                {/* Details */}
                <section className="ui-card">

                    <h2>Doctor details</h2>

                    <div className="ui-form-grid">

                        <div className="ui-field">
                            <label htmlFor="df-name">Full name</label>
                            <input
                                id="df-name"
                                type="text"
                                maxLength={100}
                                placeholder="Dr. Anil Kumar"
                                value={form.fullName}
                                onChange={(event) => handleNameChange(event.target.value)}
                                required
                            />
                        </div>

                        <div className="ui-field">
                            <label htmlFor="df-phone">Phone (optional)</label>
                            <input
                                id="df-phone"
                                type="tel"
                                maxLength={20}
                                value={form.phone}
                                onChange={(event) => setField("phone", event.target.value)}
                            />
                        </div>

                        <div className="ui-field">
                            <label htmlFor="df-spec">Specialization</label>
                            <select
                                id="df-spec"
                                value={form.specializationId}
                                onChange={(event) => setField("specializationId", event.target.value)}
                                required
                            >
                                <option value="">Select</option>
                                {options.specializations.map((item) => (
                                    <option key={item.id} value={item.id}>{item.name}</option>
                                ))}
                                <option value={OTHER}>Other (type a new one)</option>
                            </select>
                        </div>

                        {form.specializationId === OTHER && (
                            <div className="ui-field">
                                <label htmlFor="df-newspec">New specialization</label>
                                <input
                                    id="df-newspec"
                                    type="text"
                                    maxLength={60}
                                    value={form.newSpecialization}
                                    onChange={(event) => setField("newSpecialization", event.target.value)}
                                    required
                                />
                            </div>
                        )}

                        <div className="ui-field">
                            <label htmlFor="df-dept">Department</label>
                            <select
                                id="df-dept"
                                value={form.departmentId}
                                onChange={(event) => setField("departmentId", event.target.value)}
                            >
                                <option value="">Not assigned</option>
                                {options.departments.map((item) => (
                                    <option key={item.id} value={item.id}>{item.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="ui-field ui-field-wide">
                            <label htmlFor="df-qual">Qualification</label>
                            <input
                                id="df-qual"
                                type="text"
                                maxLength={150}
                                placeholder="MBBS, MD (General Medicine)"
                                value={form.qualification}
                                onChange={(event) => setField("qualification", event.target.value)}
                            />
                        </div>

                        <div className="ui-field">
                            <label htmlFor="df-exp">Experience (years)</label>
                            <input
                                id="df-exp"
                                type="number"
                                min="0"
                                max="70"
                                value={form.experienceYears}
                                onChange={(event) => setField("experienceYears", event.target.value)}
                                required
                            />
                        </div>

                        <div className="ui-field">
                            <label htmlFor="df-fee">Consultation fee (₹)</label>
                            <input
                                id="df-fee"
                                type="number"
                                min="0"
                                max="100000"
                                step="50"
                                value={form.consultationFee}
                                onChange={(event) => setField("consultationFee", event.target.value)}
                                required
                            />
                        </div>

                        <div className="ui-field ui-field-wide">
                            <label htmlFor="df-bio">About the doctor (optional)</label>
                            <textarea
                                id="df-bio"
                                rows={3}
                                maxLength={1000}
                                value={form.bio}
                                onChange={(event) => setField("bio", event.target.value)}
                            />
                        </div>

                        <label className="ui-checkbox ui-field-wide">
                            <input
                                type="checkbox"
                                checked={form.onlineConsultation}
                                onChange={(event) => setField("onlineConsultation", event.target.checked)}
                            />
                            <span>Offers online consultations</span>
                        </label>

                    </div>

                </section>


                {/* Schedule */}
                <section className="ui-card">

                    <h2>Weekly availability</h2>

                    <p className="ui-muted pt-modal-text">
                        Patients can book 30-minute slots inside these times. Use half-hour times only.
                    </p>

                    <div className="pt-presets">
                        <span>Quick fill:</span>

                        {PRESETS.map((preset) => (
                            <button
                                key={preset.label}
                                type="button"
                                className="ui-btn ui-btn-light"
                                onClick={() => applyPreset(preset)}
                            >
                                {preset.label}
                            </button>
                        ))}
                    </div>

                    <div className="pt-windows">

                        {form.availability.map((window, index) => (
                            <div className="pt-window" key={index}>

                                <select
                                    aria-label="Day"
                                    value={window.day}
                                    onChange={(event) => updateWindow(index, "day", event.target.value)}
                                >
                                    {DAY_ORDER.map((day) => (
                                        <option key={day} value={day}>{DAY_NAMES[day]}</option>
                                    ))}
                                </select>

                                <select
                                    aria-label="Start time"
                                    value={window.start}
                                    onChange={(event) => updateWindow(index, "start", event.target.value)}
                                >
                                    {TIMES.map((time) => (
                                        <option key={time} value={time}>{time}</option>
                                    ))}
                                </select>

                                <span>to</span>

                                <select
                                    aria-label="End time"
                                    value={window.end}
                                    onChange={(event) => updateWindow(index, "end", event.target.value)}
                                >
                                    {TIMES.map((time) => (
                                        <option key={time} value={time}>{time}</option>
                                    ))}
                                </select>

                                <button
                                    type="button"
                                    className="ui-btn ui-btn-danger"
                                    onClick={() => removeWindow(index)}
                                    aria-label="Remove this window"
                                >
                                    Remove
                                </button>

                            </div>
                        ))}

                    </div>

                    <div className="ui-actions">
                        <button type="button" className="ui-btn ui-btn-outline" onClick={addWindow}>
                            + Add time window
                        </button>
                    </div>

                </section>


                {/* Login (new doctors only) */}
                {!editing && (
                    <section className="ui-card">

                        <h2>Doctor&apos;s login</h2>

                        <p className="ui-muted pt-modal-text">
                            The doctor uses these to log in. They must set their own password at the
                            first login, and can change the user ID then.
                        </p>

                        <div className="ui-form-grid">

                            <div className="ui-field">
                                <label htmlFor="df-username">User ID</label>
                                <input
                                    id="df-username"
                                    type="text"
                                    autoCapitalize="none"
                                    spellCheck="false"
                                    maxLength={30}
                                    value={username}
                                    onChange={(event) => {
                                        setUsername(event.target.value);
                                        setUsernameTouched(true);
                                    }}
                                    required
                                />
                            </div>

                            <div className="ui-field">
                                <label htmlFor="df-password">Temporary password</label>

                                <div className="pt-password-row">
                                    <input
                                        id="df-password"
                                        type="text"
                                        autoComplete="off"
                                        value={password}
                                        onChange={(event) => setPassword(event.target.value)}
                                        required
                                    />

                                    <button
                                        type="button"
                                        className="ui-btn ui-btn-light"
                                        onClick={() => setPassword(generateTempPassword())}
                                    >
                                        Generate
                                    </button>
                                </div>
                            </div>

                        </div>

                    </section>
                )}


                <div className="ui-actions">
                    <button type="submit" className="ui-btn ui-btn-primary" disabled={saving}>
                        {saving ? "Saving..." : editing ? "Save changes" : "Add doctor"}
                    </button>

                    <Link to="/portal/hospital" className="ui-btn ui-btn-light">
                        Cancel
                    </Link>
                </div>

            </form>

        </div>
    );
}

export default DoctorForm;
