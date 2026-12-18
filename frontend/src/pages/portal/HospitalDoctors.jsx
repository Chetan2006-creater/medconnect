import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { usePortal } from "../../context/PortalContext";
import {
    createDoctorLogin,
    generateTempPassword,
    getHospitalDoctors,
    resetDoctorPassword,
    setDoctorActive
} from "../../services/portalService";

import "../../components/ui.css";
import "./Portal.css";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const formatPrice = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

// "Mon–Fri 09:00–13:00" style summary of a weekly schedule
const summarizeAvailability = (slots) => {

    if (!slots || slots.length === 0) {
        return "No schedule set";
    }

    const byTime = new Map();

    slots.forEach((slot) => {
        const key = `${slot.start}–${slot.end}`;
        byTime.set(key, [...(byTime.get(key) || []), slot.day]);
    });

    return [...byTime.entries()]
        .map(([time, days]) => {
            const order = [1, 2, 3, 4, 5, 6, 0].filter((day) => days.includes(day));
            return `${order.map((day) => DAY_NAMES[day]).join(", ")} ${time}`;
        })
        .join(" · ");
};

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


function HospitalDoctors() {

    const { account } = usePortal();

    const [doctors, setDoctors] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [busyId, setBusyId] = useState(null);

    // Open dialog: { type: "reset" | "login", doctor }
    const [dialog, setDialog] = useState(null);
    const [dialogUsername, setDialogUsername] = useState("");
    const [dialogPassword, setDialogPassword] = useState("");
    const [dialogError, setDialogError] = useState("");
    const [dialogSaving, setDialogSaving] = useState(false);
    const [issued, setIssued] = useState(null);


    const load = useCallback(async () => {

        try {
            setDoctors(await getHospitalDoctors());
            setError("");

        } catch (err) {
            setError(err.message);

        } finally {
            setLoading(false);
        }

    }, []);

    useEffect(() => {
        load();
    }, [load]);


    const openDialog = (type, doctor) => {
        setDialog({ type, doctor });
        setDialogUsername(type === "login" ? suggestUsername(doctor.full_name) : "");
        setDialogPassword(generateTempPassword());
        setDialogError("");
        setIssued(null);
    };

    const closeDialog = () => {
        setDialog(null);
        setIssued(null);
    };


    const handleDialogSubmit = async (event) => {

        event.preventDefault();

        setDialogSaving(true);
        setDialogError("");

        try {
            if (dialog.type === "reset") {
                await resetDoctorPassword(dialog.doctor.id, dialogPassword);
                setIssued({ username: dialog.doctor.login?.username, password: dialogPassword });

            } else {
                await createDoctorLogin(dialog.doctor.id, dialogUsername.trim(), dialogPassword);
                setIssued({ username: dialogUsername.trim().toLowerCase(), password: dialogPassword });
            }

            await load();

        } catch (err) {
            setDialogError(err.message);

        } finally {
            setDialogSaving(false);
        }
    };


    const handleToggleActive = async (doctor) => {

        const next = !doctor.is_active;

        const question = next
            ? `Activate ${doctor.full_name}? They will appear to patients again.`
            : `Deactivate ${doctor.full_name}? They will be hidden from patients and cannot log in. Existing appointments are kept.`;

        if (!window.confirm(question)) {
            return;
        }

        setBusyId(doctor.id);
        setError("");
        setMessage("");

        try {
            await setDoctorActive(doctor.id, next);
            setMessage(`${doctor.full_name} is now ${next ? "active" : "inactive"}.`);
            await load();

        } catch (err) {
            setError(err.message);

        } finally {
            setBusyId(null);
        }
    };


    if (loading) {
        return <p className="ui-status">Loading doctors...</p>;
    }

    const activeCount = doctors.filter((doctor) => doctor.is_active).length;

    return (
        <div className="ui-container">

            <div className="pt-page-head">

                <div>
                    <h1 className="ui-title">Doctors</h1>
                    <p className="ui-subtitle">
                        {account?.hospital_name || "Your hospital"} · {activeCount} active
                        {doctors.length !== activeCount ? `, ${doctors.length - activeCount} inactive` : ""}
                    </p>
                </div>

                <Link to="/portal/hospital/doctors/new" className="ui-btn ui-btn-primary">
                    + Add doctor
                </Link>

            </div>

            {message && <p className="ui-alert ui-alert-success">{message}</p>}
            {error && <p className="ui-alert ui-alert-error">{error}</p>}

            {doctors.length === 0 ? (
                <div className="ui-card pt-empty">
                    <p>No doctors yet.</p>
                    <Link to="/portal/hospital/doctors/new" className="ui-btn ui-btn-primary">
                        Add your first doctor
                    </Link>
                </div>
            ) : (
                <div className="pt-list">

                    {doctors.map((doctor) => (
                        <article
                            key={doctor.id}
                            className={doctor.is_active ? "ui-card pt-doctor" : "ui-card pt-doctor pt-doctor-off"}
                        >

                            <div className="pt-doctor-head">

                                <div>
                                    <h3>{doctor.full_name}</h3>
                                    <p className="ui-muted">
                                        {[doctor.specialization, doctor.department, doctor.qualification]
                                            .filter(Boolean).join(" • ") || "Details not added"}
                                    </p>
                                </div>

                                <div className="pt-badges">
                                    <span className={`ui-badge ${doctor.is_active ? "ui-badge-confirmed" : "ui-badge-cancelled"}`}>
                                        {doctor.is_active ? "Active" : "Inactive"}
                                    </span>
                                </div>

                            </div>

                            <p className="ui-muted">
                                {doctor.experience_years} years experience · {formatPrice(doctor.consultation_fee)}
                                {doctor.online_consultation_available ? " · Online consultation" : ""}
                            </p>

                            <p className="pt-schedule">
                                🗓 {summarizeAvailability(doctor.availability)}
                            </p>

                            <p className="pt-login-line">
                                {doctor.login ? (
                                    <>
                                        <strong>User ID:</strong> <code>{doctor.login.username}</code>
                                        {doctor.login.must_change_credentials && (
                                            <span className="ui-badge ui-badge-pending">Has not set own password yet</span>
                                        )}
                                    </>
                                ) : (
                                    <span className="ui-badge ui-badge-pending">No login yet</span>
                                )}
                            </p>

                            <div className="ui-actions pt-actions">

                                <Link
                                    to={`/portal/hospital/doctors/${doctor.id}`}
                                    className="ui-btn ui-btn-outline"
                                >
                                    Edit
                                </Link>

                                {doctor.login ? (
                                    <button
                                        type="button"
                                        className="ui-btn ui-btn-light"
                                        onClick={() => openDialog("reset", doctor)}
                                    >
                                        Reset password
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        className="ui-btn ui-btn-success"
                                        onClick={() => openDialog("login", doctor)}
                                    >
                                        Create login
                                    </button>
                                )}

                                <button
                                    type="button"
                                    className={doctor.is_active ? "ui-btn ui-btn-danger" : "ui-btn ui-btn-success"}
                                    disabled={busyId === doctor.id}
                                    onClick={() => handleToggleActive(doctor)}
                                >
                                    {doctor.is_active ? "Deactivate" : "Activate"}
                                </button>

                            </div>

                        </article>
                    ))}

                </div>
            )}


            {/* Reset password / create login dialog */}
            {dialog && (
                <div className="pt-modal-overlay" onClick={closeDialog}>

                    <div
                        className="pt-modal"
                        role="dialog"
                        aria-modal="true"
                        onClick={(event) => event.stopPropagation()}
                    >

                        {issued ? (
                            <>
                                <h2>Share these with {dialog.doctor.full_name}</h2>

                                <div className="pt-credentials">
                                    <div><span>User ID</span><code>{issued.username}</code></div>
                                    <div><span>Temporary password</span><code>{issued.password}</code></div>
                                </div>

                                <p className="ui-muted">
                                    They log in at <strong>/portal</strong> on the Doctor tab and will be asked
                                    to choose their own password. This password is not shown again.
                                </p>

                                <div className="ui-actions">
                                    <button type="button" className="ui-btn ui-btn-primary" onClick={closeDialog}>
                                        Done
                                    </button>
                                </div>
                            </>
                        ) : (
                            <form onSubmit={handleDialogSubmit}>

                                <h2>
                                    {dialog.type === "reset" ? "Reset password" : "Create login"}
                                    {" · "}{dialog.doctor.full_name}
                                </h2>

                                <p className="ui-muted pt-modal-text">
                                    {dialog.type === "reset"
                                        ? "Set a new temporary password. The doctor must change it at their next login."
                                        : "Choose a user ID and a temporary password. The doctor must change the password at first login."}
                                </p>

                                {dialogError && <p className="ui-alert ui-alert-error">{dialogError}</p>}

                                {dialog.type === "login" && (
                                    <div className="ui-field pt-gap">
                                        <label htmlFor="dlg-username">User ID</label>
                                        <input
                                            id="dlg-username"
                                            type="text"
                                            autoCapitalize="none"
                                            spellCheck="false"
                                            maxLength={30}
                                            value={dialogUsername}
                                            onChange={(event) => setDialogUsername(event.target.value)}
                                            required
                                        />
                                    </div>
                                )}

                                <div className="ui-field pt-gap">
                                    <label htmlFor="dlg-password">Temporary password</label>

                                    <div className="pt-password-row">
                                        <input
                                            id="dlg-password"
                                            type="text"
                                            autoComplete="off"
                                            value={dialogPassword}
                                            onChange={(event) => setDialogPassword(event.target.value)}
                                            required
                                        />

                                        <button
                                            type="button"
                                            className="ui-btn ui-btn-light"
                                            onClick={() => setDialogPassword(generateTempPassword())}
                                        >
                                            Generate
                                        </button>
                                    </div>
                                </div>

                                <div className="ui-actions">
                                    <button type="submit" className="ui-btn ui-btn-primary" disabled={dialogSaving}>
                                        {dialogSaving ? "Saving..." : dialog.type === "reset" ? "Set password" : "Create login"}
                                    </button>

                                    <button type="button" className="ui-btn ui-btn-light" onClick={closeDialog}>
                                        Cancel
                                    </button>
                                </div>

                            </form>
                        )}

                    </div>

                </div>
            )}

        </div>
    );
}

export default HospitalDoctors;
