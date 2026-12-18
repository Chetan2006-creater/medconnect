import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import {
    bookAppointment,
    getBookedSlots
} from "../services/appointmentService";

import "./BookingModal.css";

const SLOT_MINUTES = 30;
const MAX_DAYS_AHEAD = 60;

const pad = (value) => String(value).padStart(2, "0");

const toMinutes = (time) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
};

const fromMinutes = (total) =>
    `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;


// The database validates times in India time, so the UI does too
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

const addDays = (dateString, days) => {
    const [year, month, day] = dateString.split("-").map(Number);
    const result = new Date(Date.UTC(year, month - 1, day + days));
    return result.toISOString().slice(0, 10);
};

const getDayOfWeek = (dateString) => {
    const [year, month, day] = dateString.split("-").map(Number);
    return new Date(year, month - 1, day).getDay(); // 0 = Sunday
};

const formatDisplayDate = (dateString) => {
    const [year, month, day] = dateString.split("-").map(Number);

    return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric"
    });
};


function BookingModal({ doctor, hospital, onClose, onBooked }) {

    const { isAuthenticated, user } = useAuth();

    const india = getIndiaNow();
    const minDate = india.date;
    const maxDate = addDays(india.date, MAX_DAYS_AHEAD);

    const [date, setDate] = useState(minDate);
    const [bookedSlots, setBookedSlots] = useState([]);
    const [slotsLoading, setSlotsLoading] = useState(false);
    const [selectedSlot, setSelectedSlot] = useState("");
    const [mode, setMode] = useState("offline");
    const [reason, setReason] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [confirmation, setConfirmation] = useState(null);


    // -----------------------------------------
    // Load already-booked slots when date changes
    // -----------------------------------------

    useEffect(() => {

        if (!isAuthenticated || !date) {
            return;
        }

        let cancelled = false;

        const loadSlots = async () => {

            setSlotsLoading(true);
            setError("");
            setSelectedSlot("");

            try {
                const booked = await getBookedSlots(doctor.doctor_id, date);

                if (!cancelled) {
                    setBookedSlots(booked);
                }

            } catch (err) {
                if (!cancelled) {
                    setError(err.message);
                    setBookedSlots([]);
                }

            } finally {
                if (!cancelled) {
                    setSlotsLoading(false);
                }
            }
        };

        loadSlots();

        return () => {
            cancelled = true;
        };

    }, [date, doctor.doctor_id, isAuthenticated]);


    // -----------------------------------------
    // Build the list of 30-minute slots for the chosen day
    // -----------------------------------------

    const slots = useMemo(() => {

        if (!date) {
            return [];
        }

        const dayOfWeek = getDayOfWeek(date);
        const isToday = date === india.date;
        const nowMinutes = toMinutes(india.time);

        const result = [];

        doctor.availability
            .filter((window) => window.day_of_week === dayOfWeek)
            .forEach((window) => {

                const start = toMinutes(window.start_time.slice(0, 5));
                const end = toMinutes(window.end_time.slice(0, 5));

                for (
                    let minutes = start;
                    minutes + SLOT_MINUTES <= end;
                    minutes += SLOT_MINUTES
                ) {
                    const time = fromMinutes(minutes);

                    const inPast = isToday && minutes <= nowMinutes;
                    const taken = bookedSlots.includes(time);

                    result.push({
                        time,
                        disabled: inPast || taken,
                        reason: taken ? "Booked" : inPast ? "Passed" : ""
                    });
                }
            });

        return result.sort((a, b) => a.time.localeCompare(b.time));

    }, [date, doctor.availability, bookedSlots, india.date, india.time]);


    // -----------------------------------------
    // Submit
    // -----------------------------------------

    const handleSubmit = async () => {

        if (!selectedSlot) {
            setError("Please choose a time slot.");
            return;
        }

        setSubmitting(true);
        setError("");

        try {
            const appointment = await bookAppointment({
                doctorId: doctor.doctor_id,
                hospitalId: hospital.id,
                date,
                startTime: selectedSlot,
                mode,
                reason
            });

            setConfirmation(appointment);

            if (onBooked) {
                onBooked(appointment);
            }

        } catch (err) {
            setError(err.message);

            // Refresh slots so a just-taken slot shows as booked
            try {
                setBookedSlots(await getBookedSlots(doctor.doctor_id, date));
                setSelectedSlot("");
            } catch {
                // Ignore secondary failure; the first error is already shown
            }

        } finally {
            setSubmitting(false);
        }
    };


    // -----------------------------------------
    // Render
    // -----------------------------------------

    const isPatient = !user || user.role === "patient";

    return (
        <div
            className="bm-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={`Book appointment with ${doctor.full_name}`}
            onClick={onClose}
        >
            <div
                className="bm-modal"
                onClick={(event) => event.stopPropagation()}
            >

                <button
                    type="button"
                    className="bm-close"
                    onClick={onClose}
                    aria-label="Close"
                >
                    ×
                </button>

                <h2>Book appointment</h2>

                <p className="bm-sub">
                    {doctor.full_name} • {doctor.specialization || "General"}
                    <br />
                    {hospital.name}
                </p>


                {/* Not logged in */}
                {!isAuthenticated && (
                    <div className="bm-notice">
                        <p>Please log in to book an appointment.</p>
                        <Link to="/login" className="bm-btn bm-btn-primary">
                            Log in
                        </Link>
                    </div>
                )}

                {/* Logged in, but not a patient account */}
                {isAuthenticated && !isPatient && (
                    <div className="bm-notice">
                        <p>Only patient accounts can book appointments.</p>
                    </div>
                )}


                {/* Booking confirmed */}
                {isAuthenticated && isPatient && confirmation && (
                    <div className="bm-success">
                        <h3>Appointment requested ✓</h3>

                        <p>
                            {formatDisplayDate(confirmation.appointment_date)}
                            {" at "}
                            {confirmation.start_time.slice(0, 5)}
                        </p>

                        <p>Token number: <strong>{confirmation.token_number}</strong></p>

                        <p className="bm-muted">
                            Status: pending confirmation by the hospital.
                        </p>

                        <div className="bm-actions">
                            <Link
                                to="/appointments"
                                className="bm-btn bm-btn-primary"
                            >
                                View my appointments
                            </Link>

                            <button
                                type="button"
                                className="bm-btn bm-btn-outline"
                                onClick={onClose}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                )}


                {/* Booking form */}
                {isAuthenticated && isPatient && !confirmation && (
                    <>

                        <label className="bm-label" htmlFor="bm-date">
                            Choose a date
                        </label>

                        <input
                            id="bm-date"
                            type="date"
                            className="bm-input"
                            value={date}
                            min={minDate}
                            max={maxDate}
                            onChange={(event) => setDate(event.target.value)}
                        />

                        <span className="bm-label">Choose a time</span>

                        {slotsLoading ? (
                            <p className="bm-muted">Loading times...</p>
                        ) : slots.length === 0 ? (
                            <p className="bm-muted">
                                The doctor is not available on this day. Try another date.
                            </p>
                        ) : (
                            <div className="bm-slots">
                                {slots.map((slot) => (
                                    <button
                                        key={slot.time}
                                        type="button"
                                        disabled={slot.disabled}
                                        title={slot.reason}
                                        className={
                                            "bm-slot" +
                                            (selectedSlot === slot.time ? " bm-slot-selected" : "")
                                        }
                                        onClick={() => setSelectedSlot(slot.time)}
                                    >
                                        {slot.time}
                                    </button>
                                ))}
                            </div>
                        )}

                        <span className="bm-label">Visit type</span>

                        <div className="bm-modes">
                            <label>
                                <input
                                    type="radio"
                                    name="bm-mode"
                                    value="offline"
                                    checked={mode === "offline"}
                                    onChange={() => setMode("offline")}
                                />
                                In-person
                            </label>

                            {doctor.online_consultation_available && (
                                <label>
                                    <input
                                        type="radio"
                                        name="bm-mode"
                                        value="online"
                                        checked={mode === "online"}
                                        onChange={() => setMode("online")}
                                    />
                                    Online
                                </label>
                            )}
                        </div>

                        <label className="bm-label" htmlFor="bm-reason">
                            Reason for visit (optional)
                        </label>

                        <textarea
                            id="bm-reason"
                            className="bm-input"
                            rows={3}
                            maxLength={300}
                            value={reason}
                            onChange={(event) => setReason(event.target.value)}
                            placeholder="Briefly describe your symptoms or purpose"
                        />

                        {error && <p className="bm-error">{error}</p>}

                        <div className="bm-actions">
                            <button
                                type="button"
                                className="bm-btn bm-btn-primary"
                                onClick={handleSubmit}
                                disabled={submitting || !selectedSlot}
                            >
                                {submitting ? "Booking..." : "Confirm booking"}
                            </button>

                            <button
                                type="button"
                                className="bm-btn bm-btn-outline"
                                onClick={onClose}
                            >
                                Cancel
                            </button>
                        </div>

                    </>
                )}

            </div>
        </div>
    );
}

export default BookingModal;
