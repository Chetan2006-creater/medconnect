import {
    MapContainer,
    TileLayer,
    Marker,
    Popup,
    Circle
} from "react-leaflet";

import { Link } from "react-router-dom";

import L from "leaflet";

import "leaflet/dist/leaflet.css";

import { calculateDistance, formatDistance } from "../utils/distance";


// ==========================================
// USER LOCATION ICON
// ==========================================

const userIcon = L.divIcon({
    className: "user-location-marker",
    html: '<div class="user-location-dot"></div>',
    iconSize: [24, 24],
    iconAnchor: [12, 12]
});


// ==========================================
// HOSPITAL ICON
// ==========================================

const hospitalIcon = L.divIcon({
    className: "hospital-marker",
    html: '<div class="hospital-marker-inner">🏥</div>',
    iconSize: [40, 40],
    iconAnchor: [20, 20]
});


// ==========================================
// LOCATION MAP
// ==========================================

function LocationMap({
    latitude,
    longitude,
    hospitals = [],
    radius = 10
}) {

    const position = [latitude, longitude];

    const validHospitals = hospitals
        .filter(hospital =>
            hospital.latitude != null &&
            hospital.longitude != null &&
            !isNaN(Number(hospital.latitude)) &&
            !isNaN(Number(hospital.longitude))
        )
        .map(hospital => {

            const hospitalLatitude = Number(hospital.latitude);
            const hospitalLongitude = Number(hospital.longitude);

            const distance = calculateDistance(
                latitude,
                longitude,
                hospitalLatitude,
                hospitalLongitude
            );

            return {
                ...hospital,
                latitude: hospitalLatitude,
                longitude: hospitalLongitude,
                distance
            };

        })
        .filter(hospital =>
            radius === "all" || hospital.distance <= Number(radius)
        )
        .sort((a, b) => a.distance - b.distance);


    // Zoom to suit the radius. For "all", fit every hospital on screen.
    const zoomByRadius = { 5: 13, 10: 12, 20: 11, 50: 10 };
    const zoom = zoomByRadius[Number(radius)] || 12;

    let bounds = null;

    if (radius === "all" && validHospitals.length > 0) {

        const latitudes = [latitude, ...validHospitals.map(h => h.latitude)];
        const longitudes = [longitude, ...validHospitals.map(h => h.longitude)];

        bounds = [
            [Math.min(...latitudes), Math.min(...longitudes)],
            [Math.max(...latitudes), Math.max(...longitudes)]
        ];
    }

    // Changing the view needs a fresh map, so key it on what affects the view
    const mapKey = `${latitude}-${longitude}-${radius}-${validHospitals.length}`;

    return (

        <div className="location-map-wrapper">

            <MapContainer
                key={mapKey}
                center={position}
                zoom={zoom}
                {...(bounds
                    ? { bounds, boundsOptions: { padding: [40, 40], maxZoom: 14 } }
                    : {})}
                scrollWheelZoom={false}
                className="mediconnect-map"
            >

                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />


                {/* User Location */}
                <Marker
                    position={position}
                    icon={userIcon}
                >

                    <Popup>
                        <strong>Your Current Location</strong>
                    </Popup>

                </Marker>


                {/* Search Radius Circle */}
                {radius !== "all" && (

                    <Circle
                        center={position}
                        radius={Number(radius) * 1000}
                        pathOptions={{
                            color: "#0d9488",
                            fillColor: "#14b8a6",
                            fillOpacity: 0.10
                        }}
                    />

                )}


                {/* Hospital Markers */}
                {validHospitals.map(hospital => (

                    <Marker
                        key={hospital.id}
                        position={[
                            hospital.latitude,
                            hospital.longitude
                        ]}
                        icon={hospitalIcon}
                    >

                        <Popup>

                            <div className="hospital-map-popup">

                                <h3>
                                    {hospital.name}
                                </h3>

                                <p>
                                    {hospital.address}
                                </p>

                                {hospital.phone && (
                                    <p>
                                        <strong>Phone:</strong>{" "}
                                        {hospital.phone}
                                    </p>
                                )}

                                <p>
                                    <strong>Distance:</strong>{" "}
                                    {formatDistance(hospital.distance)}
                                </p>

                                <p>
                                    <Link to={`/hospitals/${hospital.id}`}>
                                        View details →
                                    </Link>
                                </p>

                            </div>

                        </Popup>

                    </Marker>

                ))}

            </MapContainer>

        </div>

    );
}

export default LocationMap;