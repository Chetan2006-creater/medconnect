import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import "./Home.css";

const SERVICES = [
    { icon: "🩺", name: "General Medicine", text: "General physicians and primary care" },
    { icon: "❤️", name: "Cardiology", text: "Heart and cardiovascular care" },
    { icon: "🦷", name: "Dentistry", text: "Dental consultation and treatment" },
    { icon: "👁️", name: "Ophthalmology", text: "Eye care and vision services" },
    { icon: "🧪", name: "Blood Test", text: "Diagnostic tests and reports" },
    { icon: "🩻", name: "X-ray", text: "X-rays and medical imaging" }
];

const QUICK_SEARCHES = ["Cardiology", "Blood Test", "General Medicine", "Neurology"];

const INSURANCE_TOPICS = [
    { icon: "🛡️", title: "Check your cover", text: "The sum insured, room-rent limits and exclusions decide how much you pay yourself." },
    { icon: "⏱️", title: "Know the waiting periods", text: "Existing conditions are usually covered only after a waiting period. Ask before you rely on it." },
    { icon: "💳", title: "Cashless or reimbursement", text: "Cashless needs a network hospital and approval. Otherwise you pay first and claim later." },
    { icon: "🏛️", title: "Government schemes", text: "Schemes such as Ayushman Bharat PM-JAY help eligible families with hospital costs." }
];

const FEATURES = [
    { icon: "📍", title: "Nearby Healthcare", text: "Find healthcare facilities based on your location." },
    { icon: "👨‍⚕️", title: "Find Doctors", text: "Explore doctors by specialization, experience and availability." },
    { icon: "📅", title: "Easy Appointment", text: "Book online or offline appointments with available doctors." },
    { icon: "🤖", title: "Health Assistant", text: "Ask general health questions and find the right department." }
];


function Home() {

    const navigate = useNavigate();

    const [searchTerm, setSearchTerm] = useState("");


    // Search hospitals, departments and services
    const handleSearch = () => {

        const query = searchTerm.trim();

        navigate(
            query
                ? `/hospitals?q=${encodeURIComponent(query)}`
                : "/hospitals"
        );
    };


    // The location features live on the Hospitals page
    const handleUseLocation = () => {
        navigate("/hospitals?near=me");
    };


    return (

        <div className="home-page">

            {/* Hero Section */}
            <section className="hero-section">

                <div className="hero-content">

                    <div className="hero-text">

                        <div className="hero-badge">
                            🏥 Smart Healthcare Discovery
                        </div>

                        <h1>
                            Find the right
                            <span> healthcare </span>
                            near you
                        </h1>

                        <p>
                            Find hospitals, doctors, medical services,
                            laboratories and healthcare facilities based
                            on your needs and location.
                        </p>


                        {/* Search */}
                        <div className="search-container">

                            <div className="search-box">

                                <span className="search-icon">🔍</span>

                                <input
                                    type="text"
                                    placeholder="What healthcare service do you need?"
                                    value={searchTerm}
                                    onChange={(event) =>
                                        setSearchTerm(event.target.value)
                                    }
                                    onKeyDown={(event) => {
                                        if (event.key === "Enter") {
                                            handleSearch();
                                        }
                                    }}
                                />

                            </div>

                            <button
                                className="search-button"
                                onClick={handleSearch}
                            >
                                Find Healthcare
                            </button>

                        </div>


                        {/* Quick searches and location */}
                        <div className="home-quick">

                            <span>Popular:</span>

                            {QUICK_SEARCHES.map((term) => (
                                <Link
                                    key={term}
                                    to={`/hospitals?q=${encodeURIComponent(term)}`}
                                >
                                    {term}
                                </Link>
                            ))}

                        </div>

                        <button
                            className="location-button"
                            onClick={handleUseLocation}
                        >
                            📍 Find hospitals near me
                        </button>

                    </div>


                    {/* Insurance card */}
                    <div className="hero-card ins-card">

                        <span className="ins-tag">🛡️ Health insurance</span>

                        <h3>Plan your care, protect your savings</h3>

                        <p>
                            Know the cost before you visit, and know what to ask
                            about your cover.
                        </p>

                        <ul className="ins-points">

                            <li>
                                <span>💰</span>
                                <div>
                                    <strong>Know the cost first</strong>
                                    <small>Service prices and doctor fees on every hospital page</small>
                                </div>
                            </li>

                            <li>
                                <span>🏥</span>
                                <div>
                                    <strong>Cashless or reimbursement?</strong>
                                    <small>Learn the difference before you are admitted</small>
                                </div>
                            </li>

                            <li>
                                <span>🏛️</span>
                                <div>
                                    <strong>Government schemes</strong>
                                    <small>See how to check if you are eligible</small>
                                </div>
                            </li>

                        </ul>

                        <Link to="/insurance" className="ins-cta">
                            Explore the insurance guide →
                        </Link>

                    </div>

                </div>

            </section>


            {/* Services Section */}
            <section className="services-section" id="services">

                <div className="section-heading">
                    <span>EXPLORE</span>
                    <h2>Popular Healthcare Services</h2>
                    <p>Find the healthcare service you need quickly and easily.</p>
                </div>

                <div className="services-grid">

                    {SERVICES.map((service) => (
                        <Link
                            className="service-card"
                            key={service.name}
                            to={`/hospitals?q=${encodeURIComponent(service.name)}`}
                        >
                            <div>{service.icon}</div>
                            <h3>{service.name}</h3>
                            <p>{service.text}</p>
                        </Link>
                    ))}

                </div>

            </section>


            {/* Insurance Section */}
            <section className="insurance-section" id="insurance">

                <div className="section-heading">
                    <span>HEALTH INSURANCE</span>
                    <h2>Be ready before a hospital bill arrives</h2>
                    <p>
                        A little knowledge about your cover can save a lot of money
                        and stress when you need care.
                    </p>
                </div>

                <div className="insurance-grid">

                    {INSURANCE_TOPICS.map((topic) => (
                        <div className="insurance-card" key={topic.title}>
                            <div>{topic.icon}</div>
                            <h3>{topic.title}</h3>
                            <p>{topic.text}</p>
                        </div>
                    ))}

                </div>

                <div className="insurance-actions">
                    <Link to="/insurance" className="ins-btn ins-btn-primary">
                        Read the insurance guide
                    </Link>

                    <Link to="/hospitals" className="ins-btn ins-btn-outline">
                        Compare hospital prices
                    </Link>
                </div>

                <p className="insurance-note">
                    General information only. MediConnect does not sell insurance or
                    confirm that a hospital accepts your policy.
                </p>

            </section>


            {/* Why MediConnect Section */}
            <section className="why-section" id="why-us">

                <div className="section-heading">
                    <span>WHY MEDICONNECT</span>
                    <h2>Healthcare information in one place</h2>
                    <p>
                        Make better healthcare decisions with relevant
                        information about hospitals, doctors and services.
                    </p>
                </div>

                <div className="features-grid">

                    {FEATURES.map((feature) => (
                        <div className="feature-card" key={feature.title}>
                            <div>{feature.icon}</div>
                            <h3>{feature.title}</h3>
                            <p>{feature.text}</p>
                        </div>
                    ))}

                </div>

            </section>


            {/* Emergency Section */}
            <section className="emergency-section">

                <div>
                    <h2>Need Emergency Care?</h2>

                    <p>
                        Quickly find hospitals with emergency services, ICU
                        and ambulance facilities, and see emergency numbers.
                    </p>
                </div>

                <Link to="/emergency" className="emergency-cta">
                    🚑 Find Emergency Care
                </Link>

            </section>

        </div>

    );
}

export default Home;
