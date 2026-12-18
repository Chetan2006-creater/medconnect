import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { getHospitals } from "../services/hospitalService";
import { calculateDistance, formatDistance } from "../utils/distance";

import "./Emergency.css";

// Confirm these are current for your region before a public launch
const EMERGENCY_NUMBERS = [
    {
        number: "112",
        label: "National emergency number",
        detail: "Police, fire, ambulance"
    },
    {
        number: "108",
        label: "Ambulance",
        detail: "Emergency medical transport"
    },
    {
        number: "14416",
        label: "Tele-MANAS",
        detail: "Free mental health helpline"
    }
];

const TELL_THE_OPERATOR = [
    "Where you are, with a nearby landmark",
    "What happened and how many people need help",
    "Whether the person is awake and breathing",
    "Your phone number, and stay on the line until they say you can hang up"
];


function Emergency() {

    const [hospitals, setHospitals] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [userLocation, setUserLocation] = useState(null);
    const [locationMessage, setLocationMessage] = useState("");
    const [locating, setLocating] = useState(false);


    useEffect(() => {

        let cancelled = false;

        const loadHospitals = async () => {
            try {
                const data = await getHospitals();

                if (!cancelled) {
                    setHospitals(data);
                }

            } catch (err) {
                if (!cancelled) {
                    setError(err.message || "Failed to load hospitals.");
                }

            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        loadHospitals();

        return () => {
            cancelled = true;
        };

    }, []);


    const handleUseLocation = () => {

        if (!navigator.geolocation) {
            setLocationMessage("Your browser does not support location.");
            return;
        }

        setLocating(true);
        setLocationMessage("");

        navigator.geolocation.getCurrentPosition(
            (position) => {
                setUserLocation({
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude
                });
                setLocating(false);
            },
            () => {
                setLocationMessage(
                    "Could not get your location. Allow location access, or choose a hospital from the list."
                );
                setLocating(false);
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    };


    // Hospitals with emergency care, nearest first when location is known
    const emergencyHospitals = useMemo(() => {

        const list = hospitals
            .filter((hospital) => hospital.emergency_available)
            .map((hospital) => {

                const hasCoordinates =
                    hospital.latitude !== null &&
                    hospital.latitude !== undefined &&
                    hospital.longitude !== null &&
                    hospital.longitude !== undefined;

                const distance =
                    userLocation && hasCoordinates
                        ? calculateDistance(
                            userLocation.latitude,
                            userLocation.longitude,
                            Number(hospital.latitude),
                            Number(hospital.longitude)
                        )
                        : null;

                return { ...hospital, hasCoordinates, distance };
            });

        if (userLocation) {
            list.sort((a, b) => {
                if (a.distance === null) return 1;
                if (b.distance === null) return -1;
                return a.distance - b.distance;
            });
        } else {
            list.sort((a, b) => a.name.localeCompare(b.name));
        }

        return list;

    }, [hospitals, userLocation]);


    const getDirectionsUrl = (hospital) =>
        hospital.hasCoordinates
            ? `https://www.google.com/maps/dir/?api=1&destination=${hospital.latitude},${hospital.longitude}`
            : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                [hospital.name, hospital.address, hospital.city].filter(Boolean).join(", ")
            )}`;


    return (
        <div className="em-page">

            <main className="em-content">

                {/* Banner */}
                <section className="em-banner">
                    <h1>In an emergency, call now</h1>
                    <p>
                        Do not wait for a website. If someone is in danger, call 112 or 108 immediately.
                    </p>

                    <div className="em-numbers">
                        {EMERGENCY_NUMBERS.map((item) => (
                            <a
                                key={item.number}
                                href={`tel:${item.number}`}
                                className="em-number"
                            >
                                <strong>{item.number}</strong>
                                <span>{item.label}</span>
                                <small>{item.detail}</small>
                            </a>
                        ))}
                    </div>
                </section>


                {/* What to tell the operator */}
                <section className="em-card">
                    <h2>What to tell the operator</h2>

                    <ul className="em-list">
                        {TELL_THE_OPERATOR.map((item) => (
                            <li key={item}>{item}</li>
                        ))}
                    </ul>
                </section>


                {/* Hospitals */}
                <section className="em-card">

                    <div className="em-card-head">
                        <h2>Hospitals with emergency care</h2>

                        <button
                            type="button"
                            className="em-btn em-btn-outline"
                            onClick={handleUseLocation}
                            disabled={locating}
                        >
                            {locating
                                ? "Finding location..."
                                : userLocation
                                    ? "Location found ✓"
                                    : "Sort by nearest to me"}
                        </button>
                    </div>

                    {locationMessage && (
                        <p className="em-message">{locationMessage}</p>
                    )}

                    {loading ? (
                        <p className="em-muted">Loading hospitals...</p>
                    ) : error ? (
                        <p className="em-error">{error}</p>
                    ) : emergencyHospitals.length === 0 ? (
                        <p className="em-muted">
                            No hospitals with emergency care are listed yet.
                        </p>
                    ) : (
                        <div className="em-hospitals">

                            {emergencyHospitals.map((hospital) => (
                                <article className="em-hospital" key={hospital.id}>

                                    <div className="em-hospital-main">
                                        <h3>{hospital.name}</h3>

                                        <p className="em-muted">
                                            {[hospital.address, hospital.city]
                                                .filter(Boolean)
                                                .join(", ")}
                                        </p>

                                        <p className="em-tags">
                                            <span>24/7 Emergency</span>
                                            {hospital.icu_available && <span>ICU</span>}
                                            {hospital.ambulance_available && <span>Ambulance</span>}
                                            {hospital.distance !== null && (
                                                <span className="em-distance">
                                                    {formatDistance(hospital.distance)} away
                                                </span>
                                            )}
                                        </p>
                                    </div>

                                    <div className="em-hospital-actions">

                                        {hospital.phone && (
                                            <a
                                                className="em-btn em-btn-danger"
                                                href={`tel:${hospital.phone}`}
                                            >
                                                Call
                                            </a>
                                        )}

                                        <a
                                            className="em-btn em-btn-primary"
                                            href={getDirectionsUrl(hospital)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                        >
                                            Directions
                                        </a>

                                        <Link
                                            className="em-btn em-btn-outline"
                                            to={`/hospitals/${hospital.id}`}
                                        >
                                            Details
                                        </Link>

                                    </div>

                                </article>
                            ))}

                        </div>
                    )}

                    <p className="em-footnote">
                        Hospital information may change. Call ahead if you can, but do not delay getting help.
                    </p>

                </section>

            </main>

        </div>
    );
}

export default Emergency;
