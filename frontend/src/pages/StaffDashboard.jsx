import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import {
    getStaffAppointments,
    updateAppointmentStatus
} from "../services/staffService";
import {
    calculateAge,
    formatDate,
    formatTime,
    getIndiaNow
} from "../utils/dateTime";

import "../components/ui.css";
import "./Staff.css";

const STATUS_LABELS = {
    pending: "Pending",
    confirmed: "Confirmed",
    completed: "Completed",
    cancelled: "Cancelled",
    no_show: "No show"
};

const TABS = [
    { key: "today", label: "Today & overdue" },
    { key: "pending", label: "Pending requests" },
    { key: "upcoming", label: "Upcoming" },
    { key: "history", label: "History" }
];


// Which tab an appointment belongs to
const bucketOf = (appointment, today) => {

    if (appointment.status === "cancelled") {
        return "history";
    }

    if (appointment.appointment_date === today) {
        return "today";
    }

    if (appointment.appointment_date > today) {
        return appointment.status === "completed" ? "history" : "upcoming";
    }

    // Earlier date: still pending/confirmed means it needs attention
    return ["pending", "confirmed"].includes(appointment.status)
        ? "today"
        : "history";
};


function StaffDashboard() {

    const { user } = useAuth();

    const isDoctor = user?.role === "doctor";

    const [appointments, setAppointments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const [tab, setTab] = useState("today");
    const [doctorFilter, setDoctorFilter] = useState("all");

    const [busyId, setBusyId] = useState(null);
    const [meetingLinks, setMeetingLinks] = useState({});


    const load = useCallback(async () => {

        try {
            setAppointments(await getStaffAppointments());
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


    const today = getIndiaNow().date;


    // Doctors list for the hospital admin's filter
    const doctorOptions = useMemo(() => {

        const byId = new Map();

        appointments.forEach((appointment) => {
            byId.set(appointment.doctor_id, appointment.doctor_name);
        });

        return [...byId.entries()].sort((a, b) => a[1].localeCompare(b[1]));

    }, [appointments]);


    const filtered = useMemo(() => {

        return appointments.filter(
            (appointment) =>
                doctorFilter === "all" || appointment.doctor_id === doctorFilter
        );

    }, [appointments, doctorFilter]);


    const counts = useMemo(() => {

        const result = { today: 0, pending: 0, upcoming: 0, history: 0 };

        filtered.forEach((appointment) => {

            result[bucketOf(appointment, today)] += 1;

            if (appointment.status === "pending") {
                result.pending += 1;
            }
        });

        return result;

    }, [filtered, today]);


    const visible = useMemo(() => {

        let list;

        if (tab === "pending") {
            list = filtered.filter((appointment) => appointment.status === "pending");
        } else {
            list = filtered.filter(
                (appointment) => bucketOf(appointment, today) === tab
            );
        }

        // Newest first for history, soonest first otherwise
        if (tab === "history") {
            list = [...list].reverse();
        }

        return list;

    }, [filtered, tab, today]);


    const runAction = async (appointment, status, confirmText) => {

        if (confirmText && !window.confirm(confirmText)) {
            return;
        }

        setBusyId(appointment.id);
        setError("");
        setMessage("");

        try {
            await updateAppointmentStatus(
                appointment.id,
                status,
                meetingLinks[appointment.id]
            );

            setMessage(`Appointment ${STATUS_LABELS[status].toLowerCase()}.`);
            await load();

        } catch (err) {
            setError(err.message);

        } finally {
            setBusyId(null);
        }
    };


    if (loading) {
        return <p className="ui-status">Loading your appointments...</p>;
    }


    return (
        <div className="ui-container">

            <h1 className="ui-title">
                {isDoctor ? "Doctor dashboard" : "Hospital dashboard"}
            </h1>

            <p className="ui-subtitle">
                {isDoctor
                    ? `Welcome, ${user.full_name}. Manage your appointments and patient information.`
                    : `Welcome, ${user.full_name}. Manage appointments at your hospital.`}
            </p>

            {message && <p className="ui-alert ui-alert-success">{message}</p>}
            {error && <p className="ui-alert ui-alert-error">{error}</p>}


            {/* Summary */}
            <div className="st-stats">

                <div className="st-stat">
                    <strong>{counts.today}</strong>
                    <span>Today &amp; overdue</span>
                </div>

                <div className="st-stat st-stat-warning">
                    <strong>{counts.pending}</strong>
                    <span>Waiting for confirmation</span>
                </div>

                <div className="st-stat">
                    <strong>{counts.upcoming}</strong>
                    <span>Upcoming</span>
                </div>

            </div>


            {/* Tabs and filters */}
            <div className="st-toolbar">

                <div className="ui-tabs st-tabs">
                    {TABS.map((item) => (
                        <button
                            key={item.key}
                            type="button"
                            className={tab === item.key ? "ui-tab ui-tab-active" : "ui-tab"}
                            onClick={() => setTab(item.key)}
                        >
                            {item.label} ({counts[item.key]})
                        </button>
                    ))}
                </div>

                {!isDoctor && doctorOptions.length > 1 && (
                    <label className="st-filter">
                        <span>Doctor</span>

                        <select
                            value={doctorFilter}
                            onChange={(event) => setDoctorFilter(event.target.value)}
                        >
                            <option value="all">All doctors</option>

                            {doctorOptions.map(([id, name]) => (
                                <option key={id} value={id}>
                                    {name}
                                </option>
                            ))}
                        </select>
                    </label>
                )}

            </div>


            {/* List */}
            {visible.length === 0 ? (
                <div className="ui-card st-empty">
                    <p>No appointments in this list.</p>
                </div>
            ) : (
                <div className="st-list">

                    {visible.map((appointment) => {

                        const busy = busyId === appointment.id;
                        const age = calculateAge(appointment.patient_dob);
                        const canFinish = appointment.appointment_date <= today;
                        const patientLink =
                            `${isDoctor ? "/portal/doctor" : "/portal/hospital"}` +
                            `/patients/${appointment.patient_id}?appointment=${appointment.id}`;

                        return (
                            <article className="ui-card st-item" key={appointment.id}>

                                <div className="st-item-head">

                                    <div>
                                        <h3>{appointment.patient_name}</h3>

                                        <p className="ui-muted">
                                            {[
                                                age !== null ? `${age} yrs` : null,
                                                appointment.patient_gender,
                                                appointment.patient_blood_group
                                            ].filter(Boolean).join(" • ") || "Details not provided"}
                                        </p>
                                    </div>

                                    <span className={`ui-badge ui-badge-${appointment.status}`}>
                                        {STATUS_LABELS[appointment.status]}
                                    </span>

                                </div>

                                <p className="st-when">
                                    {formatDate(appointment.appointment_date)} •{" "}
                                    {formatTime(appointment.start_time)}
                                    {appointment.token_number ? ` • Token ${appointment.token_number}` : ""}
                                </p>

                                <p className="ui-muted">
                                    {appointment.mode === "online" ? "Online consultation" : "In-person visit"}
                                    {!isDoctor ? ` • ${appointment.doctor_name}` : ""}
                                    {appointment.patient_phone ? ` • ${appointment.patient_phone}` : ""}
                                </p>

                                {appointment.reason && (
                                    <p className="st-reason">
                                        <strong>Reason:</strong> {appointment.reason}
                                    </p>
                                )}

                                {appointment.mode === "online" && appointment.meeting_link && (
                                    <p>
                                        <a
                                            href={appointment.meeting_link}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="ui-link-btn"
                                        >
                                            Open meeting link
                                        </a>
                                    </p>
                                )}


                                {/* Meeting link for online appointments awaiting confirmation */}
                                {appointment.status === "pending" && appointment.mode === "online" && (
                                    <input
                                        type="url"
                                        className="st-link-input"
                                        placeholder="Meeting link, e.g. https://meet.google.com/... (optional)"
                                        value={meetingLinks[appointment.id] || ""}
                                        onChange={(event) =>
                                            setMeetingLinks({
                                                ...meetingLinks,
                                                [appointment.id]: event.target.value
                                            })
                                        }
                                    />
                                )}


                                <div className="ui-actions st-actions">

                                    {appointment.status === "pending" && (
                                        <>
                                            <button
                                                type="button"
                                                className="ui-btn ui-btn-success"
                                                disabled={busy}
                                                onClick={() => runAction(appointment, "confirmed")}
                                            >
                                                Confirm
                                            </button>

                                            <button
                                                type="button"
                                                className="ui-btn ui-btn-danger"
                                                disabled={busy}
                                                onClick={() =>
                                                    runAction(
                                                        appointment,
                                                        "cancelled",
                                                        `Decline the appointment with ${appointment.patient_name}?`
                                                    )
                                                }
                                            >
                                                Decline
                                            </button>
                                        </>
                                    )}

                                    {appointment.status === "confirmed" && canFinish && !isDoctor && (
                                        <button
                                            type="button"
                                            className="ui-btn ui-btn-success"
                                            disabled={busy}
                                            onClick={() => runAction(appointment, "completed")}
                                        >
                                            Mark completed
                                        </button>
                                    )}

                                    {appointment.status === "confirmed" && canFinish && (
                                        <button
                                            type="button"
                                            className="ui-btn ui-btn-light"
                                            disabled={busy}
                                            onClick={() =>
                                                runAction(
                                                    appointment,
                                                    "no_show",
                                                    `Mark ${appointment.patient_name} as a no-show?`
                                                )
                                            }
                                        >
                                            No-show
                                        </button>
                                    )}

                                    {appointment.status === "confirmed" && (
                                        <button
                                            type="button"
                                            className="ui-btn ui-btn-danger"
                                            disabled={busy}
                                            onClick={() =>
                                                runAction(
                                                    appointment,
                                                    "cancelled",
                                                    `Cancel the appointment with ${appointment.patient_name}?`
                                                )
                                            }
                                        >
                                            Cancel
                                        </button>
                                    )}

                                    {appointment.status !== "cancelled" && (
                                        <Link to={patientLink} className="ui-btn ui-btn-primary">
                                            {isDoctor && ["pending", "confirmed", "completed"].includes(appointment.status)
                                                ? "Patient & notes"
                                                : "View patient"}
                                        </Link>
                                    )}

                                </div>

                            </article>
                        );
                    })}

                </div>
            )}

        </div>
    );
}

export default StaffDashboard;
