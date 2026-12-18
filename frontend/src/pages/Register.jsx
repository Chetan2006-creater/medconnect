import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { registerUser } from "../services/authService";
import "./Auth.css";

function Register() {
    const navigate = useNavigate();

    const [form, setForm] = useState({
        fullName: "",
        email: "",
        phone: "",
        password: "",
        confirmPassword: ""
    });

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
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
        setSuccess("");

        if (form.password.length < 6) {
            setError("Password must contain at least 6 characters.");
            return;
        }

        if (form.password !== form.confirmPassword) {
            setError("Passwords do not match.");
            return;
        }

        try {
            setLoading(true);

            const data = await registerUser({
                fullName: form.fullName.trim(),
                email: form.email.trim(),
                phone: form.phone.trim(),
                password: form.password
            });

            if (data.session) {
                setSuccess("Registration successful! Redirecting to MediConnect...");
                setTimeout(() => navigate("/"), 1200);
            } else {
                setSuccess(
                    "Registration successful! Please verify your email, then log in."
                );
            }
        } catch (err) {
            setError(err.message || "Registration failed. Please try again.");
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
                    <span className="visual-tag">YOUR HEALTH, OUR PRIORITY</span>
                    <h1>Healthcare made simpler, smarter and closer.</h1>
                    <p>
                        Find trusted hospitals, connect with doctors and
                        manage your healthcare journey in one place.
                    </p>

                    <div className="visual-feature">
                        <span>✓</span>
                        Discover nearby hospitals
                    </div>
                    <div className="visual-feature">
                        <span>✓</span>
                        Book appointments easily
                    </div>
                    <div className="visual-feature">
                        <span>✓</span>
                        Keep your health records organized
                    </div>
                </div>

                <div className="visual-footer">
                    Care that connects with you.
                </div>
            </div>

            <div className="auth-form-side">
                <div className="auth-form-container">
                    <div className="mobile-brand">
                        <span className="brand-icon">✚</span>
                        MediConnect
                    </div>

                    <div className="auth-heading">
                        <span className="eyebrow">GET STARTED</span>
                        <h2>Create your account</h2>
                        <p>Join MediConnect and take control of your healthcare.</p>
                    </div>

                    <form onSubmit={handleSubmit} className="auth-form">
                        <div className="form-field">
                            <label htmlFor="fullName">Full name</label>
                            <input
                                id="fullName"
                                name="fullName"
                                type="text"
                                placeholder="Enter your full name"
                                value={form.fullName}
                                onChange={handleChange}
                                autoComplete="name"
                                required
                            />
                        </div>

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
                            <label htmlFor="phone">Phone number</label>
                            <input
                                id="phone"
                                name="phone"
                                type="tel"
                                placeholder="Enter your phone number"
                                value={form.phone}
                                onChange={handleChange}
                                autoComplete="tel"
                                required
                            />
                        </div>

                        <div className="form-field">
                            <label htmlFor="password">Password</label>
                            <input
                                id="password"
                                name="password"
                                type="password"
                                placeholder="At least 6 characters"
                                value={form.password}
                                onChange={handleChange}
                                autoComplete="new-password"
                                minLength={6}
                                required
                            />
                        </div>

                        <div className="form-field">
                            <label htmlFor="confirmPassword">Confirm password</label>
                            <input
                                id="confirmPassword"
                                name="confirmPassword"
                                type="password"
                                placeholder="Re-enter your password"
                                value={form.confirmPassword}
                                onChange={handleChange}
                                autoComplete="new-password"
                                required
                            />
                        </div>

                        {error && <div className="auth-message error">{error}</div>}
                        {success && <div className="auth-message success">{success}</div>}

                        <button
                            type="submit"
                            className="auth-submit"
                            disabled={loading}
                        >
                            {loading ? "Creating account..." : "Create Account"}
                            {!loading && <span>→</span>}
                        </button>
                    </form>

                    <p className="auth-switch">
                        Already have an account? <Link to="/login">Log in</Link>
                    </p>

                    <p className="auth-terms">
                        By creating an account, you agree to use MediConnect
                        responsibly and protect your login credentials.
                    </p>
                </div>
            </div>
        </div>
    );
}

export default Register;