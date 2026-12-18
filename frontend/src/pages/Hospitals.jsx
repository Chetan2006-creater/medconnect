import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState
} from "react";

import { Link, useSearchParams } from "react-router-dom";

import { searchHospitals } from "../services/hospitalService";
import { calculateDistance, formatDistance } from "../utils/distance";
import LocationMap from "../components/LocationMap";

import "./Hospitals.css";


const RADIUS_OPTIONS = ["5", "10", "20", "50", "all"];

const FACILITY_FILTERS = [
    { key: "emergency_available", label: "Emergency" },
    { key: "icu_available", label: "ICU" },
    { key: "ambulance_available", label: "Ambulance" },
    { key: "pharmacy_available", label: "Pharmacy" },
    { key: "laboratory_available", label: "Laboratory" }
];

const MAX_DEPARTMENTS_SHOWN = 4;
const MAX_SERVICES_SHOWN = 3;


// Returns { lat, lng } for a hospital, or null if the data is unusable
const getCoordinates = (hospital) => {

    if (
        hospital.latitude === null ||
        hospital.latitude === undefined ||
        hospital.longitude === null ||
        hospital.longitude === undefined
    ) {
        return null;
    }

    const lat = Number(hospital.latitude);
    const lng = Number(hospital.longitude);

    if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        Math.abs(lat) > 90 ||
        Math.abs(lng) > 180
    ) {
        return null;
    }

    return { lat, lng };
};


const getDirectionsUrl = (hospital) => {

    const coordinates = getCoordinates(hospital);

    if (coordinates) {
        return `https://www.google.com/maps/dir/?api=1&destination=${coordinates.lat},${coordinates.lng}`;
    }

    const place = [hospital.name, hospital.address, hospital.city]
        .filter(Boolean)
        .join(", ");

    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`;
};


const formatPrice = (price) =>
    price === null || price === undefined
        ? ""
        : `₹${Number(price).toLocaleString("en-IN")}`;


function Hospitals() {

    const [searchParams, setSearchParams] = useSearchParams();

    // ---------------------------------------------
    // Values that live in the URL (shareable, survive refresh)
    //   q    search text
    //   lat, lng   the user's location
    //   r    radius filter in km
    //   near=me    ask for location as soon as the page opens
    // ---------------------------------------------

    const queryFromUrl = searchParams.get("q") || "";

    const latitudeParam = searchParams.get("lat");
    const longitudeParam = searchParams.get("lng");

    const userLatitude = latitudeParam !== null ? Number(latitudeParam) : null;
    const userLongitude = longitudeParam !== null ? Number(longitudeParam) : null;

    const hasLocation =
        userLatitude !== null &&
        userLongitude !== null &&
        Number.isFinite(userLatitude) &&
        Number.isFinite(userLongitude) &&
        Math.abs(userLatitude) <= 90 &&
        Math.abs(userLongitude) <= 180;

    const radiusParam = searchParams.get("r");
    const radius = RADIUS_OPTIONS.includes(radiusParam) ? radiusParam : "all";


    // ---------------------------------------------
    // Local state
    // ---------------------------------------------

    const [searchTerm, setSearchTerm] = useState(queryFromUrl);
    const [hospitals, setHospitals] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [facilities, setFacilities] = useState([]);
    const [sortBy, setSortBy] = useState("nearest");
    const [showMap, setShowMap] = useState(true);

    const [locating, setLocating] = useState(false);
    const [locationError, setLocationError] = useState("");

    const autoLocateStarted = useRef(false);


    // Update URL params without losing the others
    const updateParams = useCallback((changes, options) => {

        setSearchParams((previous) => {

            const next = new URLSearchParams(previous);

            Object.entries(changes).forEach(([key, value]) => {
                if (value === null || value === undefined || value === "") {
                    next.delete(key);
                } else {
                    next.set(key, String(value));
                }
            });

            return next;

        }, options);

    }, [setSearchParams]);


    // ---------------------------------------------
    // Load hospitals when the search text changes
    // ---------------------------------------------

    useEffect(() => {

        let cancelled = false;

        setSearchTerm(queryFromUrl);

        const load = async () => {

            setLoading(true);
            setError("");

            try {
                const data = await searchHospitals(queryFromUrl);

                if (!cancelled) {
                    setHospitals(data);
                }

            } catch (err) {
                console.error("Hospital loading error:", err);

                if (!cancelled) {
                    setError(err.message || "Unable to load hospitals");
                    setHospitals([]);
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

    }, [queryFromUrl]);


    // ---------------------------------------------
    // Location
    // ---------------------------------------------

    const locate = useCallback(() => {

        if (!navigator.geolocation) {
            setLocationError("Your browser does not support location.");
            updateParams({ near: null }, { replace: true });
            return;
        }

        setLocating(true);
        setLocationError("");

        navigator.geolocation.getCurrentPosition(

            (position) => {
                setLocating(false);

                updateParams(
                    {
                        lat: position.coords.latitude.toFixed(6),
                        lng: position.coords.longitude.toFixed(6),
                        near: null
                    },
                    { replace: true }
                );
            },

            (geoError) => {
                setLocating(false);

                const messages = {
                    1: "Location permission was denied. Allow location access in your browser to see nearby hospitals.",
                    2: "Your location is unavailable right now.",
                    3: "Finding your location took too long. Please try again."
                };

                setLocationError(
                    messages[geoError.code] || "Unable to get your location."
                );

                updateParams({ near: null }, { replace: true });
            },

            { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
        );

    }, [updateParams]);


    // Arriving from the home page with ?near=me asks for location once
    useEffect(() => {

        if (
            searchParams.get("near") === "me" &&
            !hasLocation &&
            !autoLocateStarted.current
        ) {
            autoLocateStarted.current = true;
            locate();
        }

    }, [searchParams, hasLocation, locate]);


    const turnOffLocation = () => {
        setLocationError("");
        updateParams({ lat: null, lng: null, r: null, near: null });
    };


    // ---------------------------------------------
    // Search
    // ---------------------------------------------

    const handleSearch = (event) => {
        event.preventDefault();
        updateParams({ q: searchTerm.trim() });
    };

    const handleClearSearch = () => {
        setSearchTerm("");
        updateParams({ q: null });
    };


    const toggleFacility = (key) => {
        setFacilities((current) =>
            current.includes(key)
                ? current.filter((item) => item !== key)
                : [...current, key]
        );
    };

    const resetFilters = () => {
        setFacilities([]);
        updateParams({ r: null });
    };


    // ---------------------------------------------
    // Distances, filters and sorting
    // ---------------------------------------------

    const withDistance = useMemo(() => {

        return hospitals.map((hospital) => {

            if (!hasLocation) {
                return hospital;
            }

            const coordinates = getCoordinates(hospital);

            return {
                ...hospital,
                distanceKm: coordinates
                    ? calculateDistance(
                        userLatitude,
                        userLongitude,
                        coordinates.lat,
                        coordinates.lng
                    )
                    : null
            };
        });

    }, [hospitals, hasLocation, userLatitude, userLongitude]);


    const effectiveSort =
        sortBy === "nearest" && !hasLocation ? "name" : sortBy;

    const visibleHospitals = useMemo(() => {

        let list = withDistance.filter((hospital) =>
            facilities.every((key) => hospital[key])
        );

        if (hasLocation && radius !== "all") {
            list = list.filter(
                (hospital) =>
                    hospital.distanceKm !== null &&
                    hospital.distanceKm !== undefined &&
                    hospital.distanceKm <= Number(radius)
            );
        }

        const sorted = [...list];

        sorted.sort((a, b) => {

            if (effectiveSort === "nearest") {
                if (a.distanceKm == null) return 1;
                if (b.distanceKm == null) return -1;
                return a.distanceKm - b.distanceKm;
            }

            if (effectiveSort === "rating") {
                return Number(b.rating || 0) - Number(a.rating || 0);
            }

            return a.name.localeCompare(b.name);
        });

        return sorted;

    }, [withDistance, facilities, hasLocation, radius, effectiveSort]);


    const filtersActive =
        facilities.length > 0 || (hasLocation && radius !== "all");

    const mapHospitals = visibleHospitals.filter(
        (hospital) => getCoordinates(hospital) !== null
    );


    // ---------------------------------------------
    // Render
    // ---------------------------------------------

    return (

        <div className="hp-page">

            {/* Search header */}
            <section className="hp-hero">

                <div className="hp-container">

                    <h1>Find Hospitals &amp; Healthcare Services</h1>

                    <p>
                        Search by hospital name, department, or medical service.
                    </p>

                    <form className="hp-search" onSubmit={handleSearch}>

                        <input
                            type="text"
                            placeholder="Try Blood Test, Cardiology, a hospital name..."
                            value={searchTerm}
                            onChange={(event) => setSearchTerm(event.target.value)}
                            aria-label="Search hospitals"
                        />

                        <button type="submit" className="hp-btn hp-btn-primary">
                            Search
                        </button>

                        {queryFromUrl && (
                            <button
                                type="button"
                                className="hp-btn hp-btn-light"
                                onClick={handleClearSearch}
                            >
                                Clear
                            </button>
                        )}

                    </form>

                </div>

            </section>


            <div className="hp-container hp-body">

                {/* Toolbar: location, radius, sort */}
                <section className="hp-toolbar">

                    <div className="hp-toolbar-row">

                        {hasLocation ? (

                            <div className="hp-location-on">
                                <span>📍 Using your location</span>

                                <button
                                    type="button"
                                    className="hp-link-btn"
                                    onClick={turnOffLocation}
                                >
                                    Turn off
                                </button>
                            </div>

                        ) : (

                            <button
                                type="button"
                                className="hp-btn hp-btn-outline"
                                onClick={locate}
                                disabled={locating}
                            >
                                {locating
                                    ? "Finding your location..."
                                    : "📍 Use my location"}
                            </button>

                        )}

                        {hasLocation && (
                            <label className="hp-field">
                                <span>Within</span>

                                <select
                                    value={radius}
                                    onChange={(event) =>
                                        updateParams({
                                            r: event.target.value === "all"
                                                ? null
                                                : event.target.value
                                        })
                                    }
                                >
                                    <option value="5">5 km</option>
                                    <option value="10">10 km</option>
                                    <option value="20">20 km</option>
                                    <option value="50">50 km</option>
                                    <option value="all">Any distance</option>
                                </select>
                            </label>
                        )}

                        <label className="hp-field hp-field-right">
                            <span>Sort by</span>

                            <select
                                value={effectiveSort}
                                onChange={(event) => setSortBy(event.target.value)}
                            >
                                {hasLocation && (
                                    <option value="nearest">Nearest</option>
                                )}
                                <option value="rating">Top rated</option>
                                <option value="name">Name (A–Z)</option>
                            </select>
                        </label>

                    </div>

                    <div className="hp-chips" role="group" aria-label="Facilities">

                        <span className="hp-chips-label">Must have:</span>

                        {FACILITY_FILTERS.map((facility) => (
                            <button
                                key={facility.key}
                                type="button"
                                aria-pressed={facilities.includes(facility.key)}
                                className={
                                    facilities.includes(facility.key)
                                        ? "hp-chip hp-chip-active"
                                        : "hp-chip"
                                }
                                onClick={() => toggleFacility(facility.key)}
                            >
                                {facility.label}
                            </button>
                        ))}

                    </div>

                    {locationError && (
                        <p className="hp-alert hp-alert-warning">{locationError}</p>
                    )}

                </section>


                {/* Map */}
                {hasLocation && !loading && !error && (

                    <section className="hp-map-section">

                        <div className="hp-section-head">

                            <h2>Map</h2>

                            <button
                                type="button"
                                className="hp-link-btn"
                                onClick={() => setShowMap((value) => !value)}
                            >
                                {showMap ? "Hide map" : "Show map"}
                            </button>

                        </div>

                        {showMap && (
                            <LocationMap
                                latitude={userLatitude}
                                longitude={userLongitude}
                                hospitals={mapHospitals}
                                radius={radius}
                            />
                        )}

                    </section>

                )}


                {/* Results */}
                <section className="hp-results">

                    <div className="hp-section-head">

                        <h2>
                            {queryFromUrl
                                ? `Results for “${queryFromUrl}”`
                                : "Available hospitals"}
                        </h2>

                        {!loading && !error && (
                            <span className="hp-count">
                                {visibleHospitals.length} found
                            </span>
                        )}

                    </div>


                    {loading && (
                        <p className="hp-message">Loading hospitals...</p>
                    )}

                    {!loading && error && (
                        <p className="hp-alert hp-alert-error">{error}</p>
                    )}


                    {!loading && !error && visibleHospitals.length === 0 && (

                        <div className="hp-empty">

                            <h3>No hospitals found</h3>

                            <p>
                                {filtersActive
                                    ? "No hospitals match your filters. Try a larger distance or fewer filters."
                                    : "Try searching with another hospital name, department, or service."}
                            </p>

                            {filtersActive && (
                                <button
                                    type="button"
                                    className="hp-btn hp-btn-primary"
                                    onClick={resetFilters}
                                >
                                    Clear filters
                                </button>
                            )}

                        </div>

                    )}


                    {!loading && !error && visibleHospitals.length > 0 && (

                        <div className="hp-grid">

                            {visibleHospitals.map((hospital) => {

                                const departments = hospital.departments || [];
                                const services = hospital.services || [];

                                return (

                                    <article className="hp-card" key={hospital.id}>

                                        <div className="hp-card-head">

                                            <div>
                                                <h3>{hospital.name}</h3>

                                                <p className="hp-address">
                                                    {[hospital.address, hospital.city]
                                                        .filter(Boolean)
                                                        .join(", ")}
                                                </p>
                                            </div>

                                            <span className="hp-rating">
                                                ★ {Number(hospital.rating || 0).toFixed(1)}
                                            </span>

                                        </div>


                                        {hasLocation && (
                                            <p className="hp-distance">
                                                {hospital.distanceKm != null
                                                    ? `📍 ${formatDistance(hospital.distanceKm)} away`
                                                    : "Distance unavailable"}
                                            </p>
                                        )}


                                        <div className="hp-badges">
                                            {FACILITY_FILTERS
                                                .filter((facility) => hospital[facility.key])
                                                .map((facility) => (
                                                    <span key={facility.key}>
                                                        {facility.label}
                                                    </span>
                                                ))}
                                        </div>


                                        <p className="hp-description">
                                            {hospital.description ||
                                                "Healthcare services available."}
                                        </p>


                                        {departments.length > 0 && (
                                            <div className="hp-block">
                                                <h4>Departments</h4>

                                                <div className="hp-tags">
                                                    {departments
                                                        .slice(0, MAX_DEPARTMENTS_SHOWN)
                                                        .map((department) => (
                                                            <span key={department.id}>
                                                                {department.name}
                                                            </span>
                                                        ))}

                                                    {departments.length > MAX_DEPARTMENTS_SHOWN && (
                                                        <span className="hp-more">
                                                            +{departments.length - MAX_DEPARTMENTS_SHOWN} more
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        )}


                                        {services.length > 0 && (
                                            <div className="hp-block">
                                                <h4>Services</h4>

                                                <ul className="hp-services">
                                                    {services
                                                        .slice(0, MAX_SERVICES_SHOWN)
                                                        .map((service) => (
                                                            <li key={service.id}>
                                                                <span>{service.name}</span>
                                                                <strong>{formatPrice(service.price)}</strong>
                                                            </li>
                                                        ))}
                                                </ul>

                                                {services.length > MAX_SERVICES_SHOWN && (
                                                    <p className="hp-more-text">
                                                        +{services.length - MAX_SERVICES_SHOWN} more services
                                                    </p>
                                                )}
                                            </div>
                                        )}


                                        <div className="hp-card-actions">

                                            <Link
                                                to={`/hospitals/${hospital.id}`}
                                                className="hp-btn hp-btn-primary"
                                            >
                                                View details
                                            </Link>

                                            <a
                                                href={getDirectionsUrl(hospital)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="hp-btn hp-btn-outline"
                                            >
                                                Directions
                                            </a>

                                            {hospital.phone && (
                                                <a
                                                    href={`tel:${hospital.phone}`}
                                                    className="hp-btn hp-btn-light"
                                                >
                                                    Call
                                                </a>
                                            )}

                                        </div>

                                    </article>

                                );

                            })}

                        </div>

                    )}

                </section>

            </div>

        </div>

    );
}

export default Hospitals;
