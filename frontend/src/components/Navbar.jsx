import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";

import { useAuth } from "../context/AuthContext";

import "./Navbar.css";


function Navbar() {

    const { session, user } = useAuth();
    const role = user?.role;
    const location = useLocation();

    const [menuOpen, setMenuOpen] = useState(false);

    // Close the mobile menu whenever the page changes
    useEffect(() => {
        setMenuOpen(false);
    }, [location.pathname]);


    return (
        <nav className="navbar">

            <div className="navbar-container">

                <Link to="/" className="logo">
                    Medi<span>Connect</span>
                </Link>

                <button
                    type="button"
                    className="nb-toggle"
                    aria-label={menuOpen ? "Close menu" : "Open menu"}
                    aria-expanded={menuOpen}
                    onClick={() => setMenuOpen((open) => !open)}
                >
                    {menuOpen ? "✕" : "☰"}
                </button>

                <div className={menuOpen ? "nb-menu nb-menu-open" : "nb-menu"}>

                    <div className="nb-links">

                        <NavLink to="/" end>
                            Home
                        </NavLink>

                        <NavLink to="/hospitals">
                            Find Hospitals
                        </NavLink>

                        <NavLink to="/insurance">
                            Insurance
                        </NavLink>

                        <NavLink to="/emergency" className="nb-emergency">
                            Emergency
                        </NavLink>

                        {session && role === "patient" && (
                            <>
                                <NavLink to="/appointments">
                                    My Appointments
                                </NavLink>

                                <NavLink to="/records">
                                    My Records
                                </NavLink>
                            </>
                        )}

                    </div>

                    <div className="nb-actions">

                        {session ? (

                            <Link
                                to="/profile"
                                className="profile-link"
                                aria-label="Open profile"
                            >
                                <span className="profile-icon">👤</span>
                                <span>Profile</span>
                            </Link>

                        ) : (

                            <>
                                <Link to="/login" className="login-btn">
                                    Login
                                </Link>

                                <Link to="/register" className="register-btn">
                                    Register
                                </Link>
                            </>

                        )}

                    </div>

                </div>

            </div>

        </nav>
    );
}

export default Navbar;
