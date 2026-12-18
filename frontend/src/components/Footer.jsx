import { Link } from "react-router-dom";

function Footer() {

    return (
        <footer className="footer">

            <div className="footer-logo">
                Medi<span>Connect</span>
            </div>

            <p>
                Smart Healthcare Discovery &amp; Hospital Management System
            </p>

            <p className="footer-links">
                <Link to="/hospitals">Find Hospitals</Link>
                <Link to="/emergency">Emergency</Link>
                <Link to="/insurance">Insurance guide</Link>
                <Link to="/appointments">My Appointments</Link>
                <Link to="/records">My Records</Link>
                <Link to="/portal">Staff portal</Link>
            </p>

            <p className="footer-copy">
                © 2026 MediConnect. All rights reserved.
            </p>

        </footer>
    );
}

export default Footer;
