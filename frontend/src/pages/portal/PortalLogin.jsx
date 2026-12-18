import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { homeFor, usePortal } from "../../context/PortalContext";
import { portalLogin } from "../../services/portalService";

import "../../components/ui.css";
import "./Portal.css";

const PORTALS = {
    doctor: {
        title: "Doctor login",
        help: "Your user ID and password are given to you by your hospital."
    },
    hospital: {
        title: "Hospital login",
        help: "Your hospital's user ID and password are given by MediConnect."
    }
};


function PortalLogin() {

    const navigate = useNavigate();
    const { account, loading, refresh } = usePortal();

    const [portal, setPortal] = useState("doctor");
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");


    // Already logged in as staff: skip the form
    useEffect(() => {

        if (!loading && account) {
            navigate(
                account.must_change_credentials
                    ? "/portal/change-credentials"
                    : homeFor(account),
                { replace: true }
            );
        }

    }, [loading, account, navigate]);


    const handleSubmit = async (event) => {

        event.preventDefault();

        setSubmitting(true);
        setError("");

        try {
            await portalLogin(username.trim(), password, portal);

            const loggedIn = await refresh();

            if (!loggedIn) {
                throw new Error("This account cannot use the staff portal.");
            }

            navigate(
                loggedIn.must_change_credentials
                    ? "/portal/change-credentials"
                    : homeFor(loggedIn),
                { replace: true }
            );

        } catch (err) {
            setError(err.message);

        } finally {
            setSubmitting(false);
        }
    };


    const content = PORTALS[portal];

    return (
        <div className="pt-auth-page">

            <div className="pt-auth-card">

                <div className="pt-auth-brand">
                    Medi<span>Connect</span>
                    <small>Staff Portal</small>
                </div>

                <div className="pt-tabs" role="tablist">

                    <button
                        type="button"
                        role="tab"
                        aria-selected={portal === "doctor"}
                        className={portal === "doctor" ? "pt-tab pt-tab-active" : "pt-tab"}
                        onClick={() => { setPortal("doctor"); setError(""); }}
                    >
                        Doctor
                    </button>

                    <button
                        type="button"
                        role="tab"
                        aria-selected={portal === "hospital"}
                        className={portal === "hospital" ? "pt-tab pt-tab-active" : "pt-tab"}
                        onClick={() => { setPortal("hospital"); setError(""); }}
                    >
                        Hospital
                    </button>

                </div>

                <h1>{content.title}</h1>

                <p className="ui-muted pt-auth-help">{content.help}</p>

                {error && <p className="ui-alert ui-alert-error">{error}</p>}

                <form onSubmit={handleSubmit}>

                    <div className="ui-field">
                        <label htmlFor="pt-username">User ID</label>
                        <input
                            id="pt-username"
                            type="text"
                            autoComplete="username"
                            autoCapitalize="none"
                            spellCheck="false"
                            value={username}
                            onChange={(event) => setUsername(event.target.value)}
                            required
                        />
                    </div>

                    <div className="ui-field pt-gap">
                        <label htmlFor="pt-password">Password</label>

                        <div className="pt-password-row">
                            <input
                                id="pt-password"
                                type={showPassword ? "text" : "password"}
                                autoComplete="current-password"
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                required
                            />

                            <button
                                type="button"
                                className="ui-btn ui-btn-light"
                                onClick={() => setShowPassword((value) => !value)}
                            >
                                {showPassword ? "Hide" : "Show"}
                            </button>
                        </div>
                    </div>

                    <button
                        type="submit"
                        className="ui-btn ui-btn-primary pt-submit"
                        disabled={submitting}
                    >
                        {submitting ? "Logging in..." : "Log in"}
                    </button>

                </form>

                <p className="pt-auth-foot">
                    Are you a patient? <Link to="/login">Go to the patient login</Link>
                </p>

            </div>

        </div>
    );
}

export default PortalLogin;
