import { Link } from "react-router-dom";

import "../layouts/MainLayout.css";

function NotFound() {

    return (
        <div className="nf-page">
            <h1>404</h1>
            <p>We could not find the page you are looking for.</p>
            <Link to="/">Back to home</Link>
        </div>
    );
}

export default NotFound;
