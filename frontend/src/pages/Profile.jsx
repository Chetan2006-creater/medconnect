
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../services/supabase";
import "./Profile.css";

// Quick links shown on the profile page, depending on who is logged in
const PATIENT_OPTIONS = [
    { icon: "📅", title: "My Appointments", text: "View and manage your appointments", to: "/appointments" },
    { icon: "📋", title: "Medical Records", text: "Your health profile, allergies and conditions", to: "/records?tab=health" },
    { icon: "💊", title: "Prescriptions", text: "Notes and prescriptions from your doctors", to: "/records?tab=notes" },
    { icon: "🧪", title: "Test Reports", text: "Upload and view your laboratory reports", to: "/records?tab=reports" },
    { icon: "💳", title: "Bills", text: "View your medical bills", soon: true }
];

const STAFF_OPTIONS = [
    { icon: "📊", title: "Staff portal", text: "Appointments, patients and reports", to: "/portal" },
    { icon: "🏥", title: "Find Hospitals", text: "Browse hospitals and doctors", to: "/hospitals" }
];

const Profile = () => {
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [success, setSuccess] = useState("");

    const [formData, setFormData] = useState({
        full_name: "",
        phone: ""
    });

    const isStaff =
        profile?.role === "doctor" || profile?.role === "hospital_admin";

    const fileInputRef = useRef(null);
    const navigate = useNavigate();

    // Load the logged-in user's profile.
    useEffect(() => {
        const loadProfile = async () => {
            try {
                const {
                    data: { user },
                    error: authError
                } = await supabase.auth.getUser();

                if (authError || !user) {
                    navigate("/login");
                    return;
                }

                const { data, error: profileError } = await supabase
                    .from("users")
                    .select("full_name, email, phone, role, profile_image")
                    .eq("auth_id", user.id)
                    .maybeSingle();

                if (profileError) {
                    setError(profileError.message);
                    return;
                }

                if (!data) {
                    setError("Your profile was not found.");
                    return;
                }

                setProfile(data);

                setFormData({
                    full_name: data.full_name || "",
                    phone: data.phone || ""
                });

            } catch (err) {
                console.error("Profile loading error:", err);
                setError("Unable to load your profile.");
            } finally {
                setLoading(false);
            }
        };

        loadProfile();
    }, [navigate]);

    // Update form fields.
    const handleChange = (event) => {
        const { name, value } = event.target;

        setFormData((previous) => ({
            ...previous,
            [name]: value
        }));
    };

    // Start editing.
    const handleEdit = () => {
        setFormData({
            full_name: profile.full_name || "",
            phone: profile.phone || ""
        });

        setError("");
        setSuccess("");
        setEditing(true);
    };

    // Cancel editing.
    const handleCancel = () => {
        setFormData({
            full_name: profile.full_name || "",
            phone: profile.phone || ""
        });

        setEditing(false);
        setError("");
    };

    // Save updated profile details.
    const handleSave = async (event) => {
        event.preventDefault();

        const fullName = formData.full_name.trim();
        const phone = formData.phone.trim();

        if (!fullName) {
            setError("Full name cannot be empty.");
            return;
        }

        if (phone && !/^[0-9+\-\s()]{7,20}$/.test(phone)) {
            setError("Please enter a valid phone number.");
            return;
        }

        setSaving(true);
        setError("");
        setSuccess("");

        try {
            const {
                data: { user },
                error: authError
            } = await supabase.auth.getUser();

            if (authError || !user) {
                navigate("/login");
                return;
            }

            const { data, error: updateError } = await supabase
                .from("users")
                .update({
                    full_name: fullName,
                    phone: phone
                })
                .eq("auth_id", user.id)
                .select("full_name, email, phone, role, profile_image")
                .single();

            if (updateError) {
                throw updateError;
            }

            setProfile(data);
            setFormData({
                full_name: data.full_name || "",
                phone: data.phone || ""
            });

            setEditing(false);
            setSuccess("Your profile has been updated successfully.");

        } catch (err) {
            console.error("Profile update error:", err);
            setError(err.message || "Unable to update your profile.");
        } finally {
            setSaving(false);
        }
    };

    // Upload a profile picture.
    const handleImageUpload = async (event) => {
        const file = event.target.files?.[0];

        // Allow the same file to be selected again later.
        event.target.value = "";

        if (!file) return;

        if (!file.type.startsWith("image/")) {
            setError("Please select a valid image.");
            return;
        }

        if (file.size > 2 * 1024 * 1024) {
            setError("Image size must be less than 2 MB.");
            return;
        }

        setUploading(true);
        setError("");
        setSuccess("");

        try {
            const {
                data: { user },
                error: authError
            } = await supabase.auth.getUser();

            if (authError || !user) {
                navigate("/login");
                return;
            }

            const extension = file.name.split(".").pop().toLowerCase();
            const filePath = `${user.id}/${crypto.randomUUID()}.${extension}`;

            const { error: uploadError } = await supabase.storage
                .from("profile-images")
                .upload(filePath, file, {
                    cacheControl: "3600",
                    upsert: false
                });

            if (uploadError) {
                throw uploadError;
            }

            const { data: publicUrlData } = supabase.storage
                .from("profile-images")
                .getPublicUrl(filePath);

            const imageUrl = publicUrlData.publicUrl;

            const { data, error: updateError } = await supabase
                .from("users")
                .update({
                    profile_image: imageUrl
                })
                .eq("auth_id", user.id)
                .select("full_name, email, phone, role, profile_image")
                .single();

            if (updateError) {
                throw updateError;
            }

            setProfile(data);
            setSuccess("Profile picture updated successfully.");

        } catch (err) {
            console.error("Image upload error:", err);
            setError(err.message || "Unable to upload profile picture.");
        } finally {
            setUploading(false);
        }
    };

    // Logout.
    const handleLogout = async () => {
        const { error: logoutError } = await supabase.auth.signOut();

        if (logoutError) {
            setError(logoutError.message);
            return;
        }

        navigate("/login");
    };

    if (loading) {
        return (
            <div className="profile-message">
                <div className="loading-spinner"></div>
                <p>Loading your profile...</p>
            </div>
        );
    }

    if (error && !profile) {
        return (
            <div className="profile-message">
                <div className="error-icon">⚠️</div>
                <h2>Unable to load profile</h2>
                <p>{error}</p>
                <Link to="/" className="profile-home-button">
                    Back to Home
                </Link>
            </div>
        );
    }

    return (
        <div className="profile-page">

            <header className="profile-header">
                <Link to="/" className="profile-logo">
                    Medi<span>Connect</span>
                </Link>

                <div className="profile-header-actions">
                    <Link to="/" className="back-home-link">
                        ← Home
                    </Link>

                    <button
                        className="logout-button"
                        onClick={handleLogout}
                    >
                        Logout
                    </button>
                </div>
            </header>

            <main className="profile-container">

                <section className="profile-card">

                    {/* Profile picture */}
                    <div className="profile-avatar-wrapper">

                        <div className="profile-avatar">
                            {profile?.profile_image ? (
                                <img
                                    src={profile.profile_image}
                                    alt="Profile"
                                    className="profile-avatar-image"
                                />
                            ) : (
                                profile?.full_name
                                    ? profile.full_name.charAt(0).toUpperCase()
                                    : "U"
                            )}
                        </div>

                        <button
                            type="button"
                            className="change-photo-button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={uploading}
                        >
                            {uploading ? "Uploading..." : "Change Photo"}
                        </button>

                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            hidden
                            onChange={handleImageUpload}
                        />

                    </div>

                    <h1>{profile?.full_name || "User"}</h1>

                    <p className="profile-role">
                        {profile?.role
                            ? profile.role.replaceAll("_", " ").toUpperCase()
                            : "PATIENT"}
                    </p>

                    {success && (
                        <div className="profile-success">
                            ✓ {success}
                        </div>
                    )}

                    {error && (
                        <div className="profile-error">
                            {error}
                        </div>
                    )}

                    {/* Personal information */}
                    <div className="profile-section">

                        <div className="profile-section-heading">
                            <h2>Personal Information</h2>

                            {!editing && (
                                <button
                                    type="button"
                                    className="edit-profile-button"
                                    onClick={handleEdit}
                                >
                                    ✏️ Edit Profile
                                </button>
                            )}
                        </div>

                        {editing ? (
                            <form
                                className="edit-profile-form"
                                onSubmit={handleSave}
                            >
                                <div className="form-group">
                                    <label htmlFor="full_name">
                                        Full Name
                                    </label>

                                    <input
                                        id="full_name"
                                        name="full_name"
                                        type="text"
                                        value={formData.full_name}
                                        onChange={handleChange}
                                        maxLength={100}
                                        required
                                    />
                                </div>

                                <div className="form-group">
                                    <label htmlFor="email">
                                        Email Address
                                    </label>

                                    <input
                                        id="email"
                                        type="email"
                                        value={profile?.email || ""}
                                        disabled
                                    />

                                    <small>
                                        Email cannot be changed here.
                                    </small>
                                </div>

                                <div className="form-group">
                                    <label htmlFor="phone">
                                        Phone Number
                                    </label>

                                    <input
                                        id="phone"
                                        name="phone"
                                        type="tel"
                                        value={formData.phone}
                                        onChange={handleChange}
                                        maxLength={20}
                                        placeholder="Enter your phone number"
                                    />
                                </div>

                                <div className="edit-profile-actions">
                                    <button
                                        type="submit"
                                        className="save-profile-button"
                                        disabled={saving}
                                    >
                                        {saving ? "Saving..." : "Save Changes"}
                                    </button>

                                    <button
                                        type="button"
                                        className="cancel-profile-button"
                                        onClick={handleCancel}
                                        disabled={saving}
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <div className="profile-details">

                                <div className="profile-detail">
                                    <div className="detail-icon">👤</div>
                                    <div>
                                        <span>Full Name</span>
                                        <strong>
                                            {profile?.full_name || "Not provided"}
                                        </strong>
                                    </div>
                                </div>

                                <div className="profile-detail">
                                    <div className="detail-icon">✉️</div>
                                    <div>
                                        <span>Email Address</span>
                                        <strong>
                                            {profile?.email || "Not provided"}
                                        </strong>
                                    </div>
                                </div>

                                <div className="profile-detail">
                                    <div className="detail-icon">📱</div>
                                    <div>
                                        <span>Phone Number</span>
                                        <strong>
                                            {profile?.phone || "Not provided"}
                                        </strong>
                                    </div>
                                </div>

                                <div className="profile-detail">
                                    <div className="detail-icon">🏥</div>
                                    <div>
                                        <span>Account Type</span>
                                        <strong>
                                            {profile?.role?.replaceAll("_", " ") || "Patient"}
                                        </strong>
                                    </div>
                                </div>

                            </div>
                        )}
                    </div>

                    {/* Healthcare options */}
                    <div className="profile-section">
                        <h2>{isStaff ? "My Work" : "My Healthcare"}</h2>

                        <div className="profile-options">

                            {(isStaff ? STAFF_OPTIONS : PATIENT_OPTIONS).map((option) =>
                                option.soon ? (

                                    <div
                                        className="profile-option profile-option-soon"
                                        key={option.title}
                                    >
                                        <span>{option.icon}</span>
                                        <div>
                                            <strong>
                                                {option.title}
                                                <em className="profile-soon-tag">Coming soon</em>
                                            </strong>
                                            <p>{option.text}</p>
                                        </div>
                                    </div>

                                ) : (

                                    <Link
                                        to={option.to}
                                        className="profile-option"
                                        key={option.title}
                                    >
                                        <span>{option.icon}</span>
                                        <div>
                                            <strong>{option.title}</strong>
                                            <p>{option.text}</p>
                                        </div>
                                    </Link>

                                )
                            )}

                        </div>
                    </div>

                </section>
            </main>

            <footer className="profile-footer">
                <p>© 2026 MediConnect. All rights reserved.</p>
            </footer>

        </div>
    );
};

export default Profile;
