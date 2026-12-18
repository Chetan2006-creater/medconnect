import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { loginUser } from "../services/authService";
import "./Auth.css";

function Login() {
    const navigate = useNavigate();

    const [form, setForm] = useState({
        email: "",
        password: ""
    });

    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const handleChange = (e) => {
        setForm({
            ...form,
            [e.target.name]: e.target.value
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        try {
            setLoading(true);

            await loginUser({
                email: form.email.trim(),
                password: form.password
            });

            navigate("/");
        } catch (err) {
            setError(err.message || "Login failed. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-page">
            <div className="auth-visual">
                <Link to="/" className="auth-brand">
                    <span className="brand-icon">✚</span>
                    MediConnect
                </Link>

                <div className="visual-content">
                    <span className="visual-tag">WELCOME BACK</span>
                    <h1>Your healthcare journey, all in one place.</h1>
                    <p>
                        Sign in to find healthcare services, manage
                        appointments and access your personal dashboard.
                    </p>

                    <div className="visual-feature">
                        <span>✓</span>
                        Connect with healthcare providers
                    </div>
                    <div className="visual-feature">
                        <span>✓</span>
                        Manage your appointments
                    </div>
                    <div className="visual-feature">
                        <span>✓</span>
                        Access your healthcare information
                    </div>
                </div>

                <div className="visual-footer">
                    Care that connects with you.
                </div>
            </div>

            <div className="auth-form-side">
                <div className="auth-form-container login-container">
                    <div className="mobile-brand">
                        <span className="brand-icon">✚</span>
                        MediConnect
                    </div>

                    <div className="auth-heading">
                        <span className="eyebrow">WELCOME BACK</span>
                        <h2>Log in to your account</h2>
                        <p>Enter your details to continue to MediConnect.</p>
                    </div>

                    <form onSubmit={handleSubmit} className="auth-form">
                        <div className="form-field">
                            <label htmlFor="email">Email address</label>
                            <input
                                id="email"
                                name="email"
                                type="email"
                                placeholder="you@example.com"
                                value={form.email}
                                onChange={handleChange}
                                autoComplete="email"
                                required
                            />
                        </div>

                        <div className="form-field">
                            <label htmlFor="password">Password</label>
                            <input
                                id="password"
                                name="password"
                                type="password"
                                placeholder="Enter your password"
                                value={form.password}
                                onChange={handleChange}
                                autoComplete="current-password"
                                required
                            />
                        </div>

                        {error && <div className="auth-message error">{error}</div>}

                        <button
                            type="submit"
                            className="auth-submit"
                            disabled={loading}
                        >
                            {loading ? "Logging in..." : "Log In"}
                            {!loading && <span>→</span>}
                        </button>
                    </form>

                    <p className="auth-switch">
                        Don't have an account? <Link to="/register">Create one</Link>
                    </p>

                    <p className="auth-terms">
                        Your account information is protected by Supabase
                        Authentication.
                    </p>
                </div>
            </div>
        </div>
    );
}

export default Login;