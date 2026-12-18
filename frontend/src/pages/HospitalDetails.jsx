import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { getHospitalById } from "../services/hospitalService";
import BookingModal from "../components/BookingModal";

import "./HospitalDetails.css";

// day_of_week in the database: 0 = Sunday ... 6 = Saturday
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const FACILITIES = [
    { key: "emergency_available", label: "24/7 Emergency" },
    { key: "icu_available", label: "ICU" },
    { key: "ambulance_available", label: "Ambulance" },
    { key: "pharmacy_available", label: "Pharmacy" },
    { key: "laboratory_available", label: "Laboratory" }
];

const formatTime = (time) => (time ? time.slice(0, 5) : "");

const formatPrice = (price) => {
    if (price === null || price === undefined) {
        return "Price unavailable";
    }

    return `₹${Number(price).toLocaleString("en-IN")}`;
};

function HospitalDetails() {

    const { id } = useParams();

    const [hospital, setHospital] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [bookingDoctor, setBookingDoctor] = useState(null);

    useEffect(() => {

        let cancelled = false;

        const loadHospital = async () => {

            setLoading(true);
            setError("");

            try {
                const data = await getHospitalById(id);

                if (!cancelled) {
                    setHospital(data);
                }

            } catch (err) {
                if (!cancelled) {
                    setError(
                        err.message || "Failed to load hospital details."
                    );
                }

            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        loadHospital();

        // Avoid setting state if the user leaves the page early
        return () => {
            cancelled = true;
        };

    }, [id]);


    // -----------------------------------------
    // Loading / error states
    // -----------------------------------------

    if (loading) {
        return (
            <div className="hd-page">
                <p className="hd-status">Loading hospital details...</p>
            </div>
        );
    }

    if (error || !hospital) {
        return (
            <div className="hd-page">
                <div className="hd-status hd-error">
                    <h2>Hospital not available</h2>
                    <p>{error || "This hospital could not be found."}</p>
                    <Link to="/hospitals" className="hd-back">
                        ← Back to hospitals
                    </Link>
                </div>
            </div>
        );
    }


    // -----------------------------------------
    // Derived values
    // -----------------------------------------

    const hasCoordinates =
        hospital.latitude !== null &&
        hospital.latitude !== undefined &&
        hospital.longitude !== null &&
        hospital.longitude !== undefined;

    // Google Maps opens with the visitor's current location as the start
    const directionsUrl = hasCoordinates
        ? `https://www.google.com/maps/dir/?api=1&destination=${hospital.latitude},${hospital.longitude}`
        : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
            [hospital.name, hospital.address, hospital.city].filter(Boolean).join(", ")
        )}`;

    const availableFacilities = FACILITIES.filter(
        (facility) => hospital[facility.key]
    );

    const locationLine = [hospital.address, hospital.city, hospital.state, hospital.pincode]
        .filter(Boolean)
        .join(", ");


    return (
        <div className="hd-page">

            <main className="hd-content">

                <Link to="/hospitals" className="hd-back">
                    ← Back to hospitals
                </Link>

                {/* Hero */}
                <section className="hd-card hd-hero">

                    <div className="hd-hero-main">
                        <h1>{hospital.name}</h1>
                        <p className="hd-address">{locationLine}</p>

                        {availableFacilities.length > 0 && (
                            <div className="hd-tags">
                                {availableFacilities.map((facility) => (
                                    <span key={facility.key}>
                                        {facility.label}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="hd-hero-side">

                        <span className="hd-rating">
                            ★ {Number(hospital.rating || 0).toFixed(1)}
                        </span>

                        <a
                            className="hd-btn hd-btn-primary"
                            href={directionsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Get directions
                        </a>

                        {hospital.phone && (
                            <a
                                className="hd-btn hd-btn-outline"
                                href={`tel:${hospital.phone}`}
                            >
                                Call {hospital.phone}
                            </a>
                        )}

                    </div>

                </section>


                {/* About */}
                <section className="hd-card">
                    <h2>About</h2>
                    <p>
                        {hospital.description ||
                            "Healthcare services available."}
                    </p>

                    {hospital.email && (
                        <p className="hd-muted">
                            Email:{" "}
                            <a href={`mailto:${hospital.email}`}>
                                {hospital.email}
                            </a>
                        </p>
                    )}
                </section>


                {/* Departments */}
                <section className="hd-card">
                    <h2>Departments</h2>

                    {hospital.departments.length > 0 ? (
                        <div className="hd-tags">
                            {hospital.departments.map((department) => (
                                <span key={department.id}>
                                    {department.name}
                                </span>
                            ))}
                        </div>
                    ) : (
                        <p className="hd-muted">No departments listed.</p>
                    )}
                </section>


                {/* Services */}
                <section className="hd-card">
                    <h2>Services</h2>

                    {hospital.services.length > 0 ? (
                        <div className="hd-list">
                            {hospital.services.map((service) => (
                                <div className="hd-list-item" key={service.id}>
                                    <span>{service.name}</span>
                                    <strong>{formatPrice(service.price)}</strong>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="hd-muted">No services listed.</p>
                    )}
                </section>


                {/* Doctors */}
                <section className="hd-card">
                    <h2>Doctors</h2>

                    {hospital.doctors.length > 0 ? (
                        <div className="hd-doctors">

                            {hospital.doctors.map((doctor) => (
                                <article
                                    className="hd-doctor"
                                    key={`${doctor.doctor_id}-${doctor.hospital_id}`}
                                >

                                    <div className="hd-doctor-head">
                                        <div>
                                            <h3>{doctor.full_name}</h3>
                                            <p className="hd-muted">
                                                {doctor.specialization || "General"}
                                                {doctor.qualification
                                                    ? ` • ${doctor.qualification}`
                                                    : ""}
                                            </p>
                                        </div>

                                        <strong>
                                            {formatPrice(doctor.consultation_fee)}
                                        </strong>
                                    </div>

                                    <p className="hd-muted">
                                        {doctor.experience_years} years experience
                                        {doctor.online_consultation_available
                                            ? " • Online consultation available"
                                            : ""}
                                    </p>

                                    {doctor.availability.length > 0 ? (
                                        <div className="hd-tags hd-slots">
                                            {doctor.availability.map((slot, index) => (
                                                <span key={index}>
                                                    {DAY_NAMES[slot.day_of_week]}{" "}
                                                    {formatTime(slot.start_time)}–
                                                    {formatTime(slot.end_time)}
                                                </span>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="hd-muted">
                                            Availability not listed.
                                        </p>
                                    )}

                                    <button
                                        type="button"
                                        className="hd-btn hd-btn-primary"
                                        disabled={doctor.availability.length === 0}
                                        onClick={() => setBookingDoctor(doctor)}
                                    >
                                        Book appointment
                                    </button>

                                </article>
                            ))}

                        </div>
                    ) : (
                        <p className="hd-muted">
                            No doctors listed for this hospital yet.
                        </p>
                    )}
                </section>

            </main>

            {bookingDoctor && (
                <BookingModal
                    doctor={bookingDoctor}
                    hospital={hospital}
                    onClose={() => setBookingDoctor(null)}
                />
            )}

        </div>
    );
}

export default HospitalDetails;
