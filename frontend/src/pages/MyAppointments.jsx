import { useCallback, useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import {
    cancelAppointment,
    getMyAppointments
} from "../services/appointmentService";

import "./MyAppointments.css";

const STATUS_LABELS = {
    pending: "Pending",
    confirmed: "Confirmed",
    completed: "Completed",
    cancelled: "Cancelled",
    no_show: "No show"
};

const getIndiaNow = () => {

    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
    }).formatToParts(new Date());

    const get = (type) => parts.find((part) => part.type === type).value;

    return {
        date: `${get("year")}-${get("month")}-${get("day")}`,
        time: `${get("hour")}:${get("minute")}`
    };
};

const formatDate = (dateString) => {
    const [year, month, day] = dateString.split("-").map(Number);

    return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric"
    });
};


function MyAppointments() {

    const { isAuthenticated, loading: authLoading } = useAuth();

    const [appointments, setAppointments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [tab, setTab] = useState("upcoming");
    const [cancellingId, setCancellingId] = useState(null);


    const loadAppointments = useCallback(async () => {

        setLoading(true);
        setError("");

        try {
            setAppointments(await getMyAppointments());
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }

    }, []);


    useEffect(() => {
        if (isAuthenticated) {
            loadAppointments();
        }
    }, [isAuthenticated, loadAppointments]);


    const handleCancel = async (appointment) => {

        const confirmed = window.confirm(
            `Cancel your appointment with ${appointment.doctor_name} on ` +
            `${formatDate(appointment.appointment_date)} at ` +
            `${appointment.start_time.slice(0, 5)}?`
        );

        if (!confirmed) {
            return;
        }

        setCancellingId(appointment.id);
        setError("");
        setMessage("");

        try {
            await cancelAppointment(appointment.id);
            setMessage("Appointment cancelled.");
            await loadAppointments();
        } catch (err) {
            setError(err.message);
        } finally {
            setCancellingId(null);
        }
    };


    // Wait for the session check before deciding to redirect
    if (authLoading) {
        return (
            <div className="ma-page">
                <p className="ma-status">Loading...</p>
            </div>
        );
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }


    const now = getIndiaNow();

    const isUpcoming = (appointment) => {

        if (!["pending", "confirmed"].includes(appointment.status)) {
            return false;
        }

        const end = (appointment.end_time || appointment.start_time).slice(0, 5);

        return (
            appointment.appointment_date > now.date ||
            (appointment.appointment_date === now.date && end >= now.time)
        );
    };

    const upcoming = appointments.filter(isUpcoming);

    // Most recent first for history
    const history = appointments
        .filter((appointment) => !isUpcoming(appointment))
        .reverse();

    const visible = tab === "upcoming" ? upcoming : history;


    return (
        <div className="ma-page">

            <main className="ma-content">

                <h1>My appointments</h1>

                <div className="ma-tabs">
                    <button
                        type="button"
                        className={tab === "upcoming" ? "ma-tab ma-tab-active" : "ma-tab"}
                        onClick={() => setTab("upcoming")}
                    >
                        Upcoming ({upcoming.length})
                    </button>

                    <button
                        type="button"
                        className={tab === "history" ? "ma-tab ma-tab-active" : "ma-tab"}
                        onClick={() => setTab("history")}
                    >
                        History ({history.length})
                    </button>
                </div>

                {message && <p className="ma-message">{message}</p>}
                {error && <p className="ma-error">{error}</p>}

                {loading ? (
                    <p className="ma-status">Loading your appointments...</p>
                ) : visible.length === 0 ? (
                    <div className="ma-empty">
                        <p>
                            {tab === "upcoming"
                                ? "You have no upcoming appointments."
                                : "No past appointments yet."}
                        </p>

                        {tab === "upcoming" && (
                            <Link to="/hospitals" className="ma-btn ma-btn-primary">
                                Find a hospital
                            </Link>
                        )}
                    </div>
                ) : (
                    <div className="ma-list">

                        {visible.map((appointment) => (
                            <article className="ma-card" key={appointment.id}>

                                <div className="ma-card-head">
                                    <div>
                                        <h3>{appointment.doctor_name}</h3>
                                        <p className="ma-muted">
                                            {appointment.specialization || "General"}
                                        </p>
                                    </div>

                                    <span className={`ma-badge ma-badge-${appointment.status}`}>
                                        {STATUS_LABELS[appointment.status] || appointment.status}
                                    </span>
                                </div>

                                <p className="ma-when">
                                    {formatDate(appointment.appointment_date)} •{" "}
                                    {appointment.start_time.slice(0, 5)}
                                    {appointment.token_number
                                        ? ` • Token ${appointment.token_number}`
                                        : ""}
                                </p>

                                <p className="ma-muted">
                                    {appointment.hospital_name}
                                    {appointment.hospital_address
                                        ? `, ${appointment.hospital_address}`
                                        : ""}
                                </p>

                                <p className="ma-muted">
                                    {appointment.mode === "online" ? "Online consultation" : "In-person visit"}
                                    {appointment.reason ? ` • ${appointment.reason}` : ""}
                                </p>

                                {tab === "upcoming" && (
                                    <div className="ma-actions">

                                        <Link
                                            to={`/hospitals/${appointment.hospital_id}`}
                                            className="ma-btn ma-btn-outline"
                                        >
                                            Hospital details
                                        </Link>

                                        <button
                                            type="button"
                                            className="ma-btn ma-btn-danger"
                                            disabled={cancellingId === appointment.id}
                                            onClick={() => handleCancel(appointment)}
                                        >
                                            {cancellingId === appointment.id
                                                ? "Cancelling..."
                                                : "Cancel appointment"}
                                        </button>

                                    </div>
                                )}

                            </article>
                        ))}

                    </div>
                )}

            </main>

        </div>
    );
}

export default MyAppointments;
