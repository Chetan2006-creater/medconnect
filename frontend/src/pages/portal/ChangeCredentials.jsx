import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { homeFor, usePortal } from "../../context/PortalContext";
import { changeCredentials } from "../../services/portalService";

import "../../components/ui.css";
import "./Portal.css";


// Used right after the very first login (required) and from "Account" later
function ChangeCredentials() {

    const navigate = useNavigate();
    const { account, refresh } = usePortal();

    const forced = account?.must_change_credentials === true;

    const [currentPassword, setCurrentPassword] = useState("");
    const [newUsername, setNewUsername] = useState(account?.username || "");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showPasswords, setShowPasswords] = useState(false);

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");


    const handleSubmit = async (event) => {

        event.preventDefault();

        setError("");
        setMessage("");

        if (newPassword && newPassword !== confirmPassword) {
            setError("The new password and its confirmation do not match.");
            return;
        }

        setSaving(true);

        try {
            await changeCredentials({
                currentPassword,
                newUsername: newUsername.trim(),
                newPassword
            });

            const updated = await refresh();

            if (forced && updated) {
                navigate(homeFor(updated), { replace: true });
                return;
            }

            setMessage("Your details were saved.");
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");

        } catch (err) {
            setError(err.message);

        } finally {
            setSaving(false);
        }
    };


    const inputType = showPasswords ? "text" : "password";

    return (
        <div className="ui-container pt-narrow">

            <h1 className="ui-title">
                {forced ? "Set your own password" : "Account"}
            </h1>

            <p className="ui-subtitle">
                {forced
                    ? "You are using a password that was given to you. Choose your own to continue. You can also pick a new user ID."
                    : "Change your user ID or password."}
            </p>

            {message && <p className="ui-alert ui-alert-success">{message}</p>}
            {error && <p className="ui-alert ui-alert-error">{error}</p>}

            <form className="ui-card" onSubmit={handleSubmit}>

                <div className="ui-form-grid">

                    <div className="ui-field ui-field-wide">
                        <label htmlFor="cc-current">Current password</label>
                        <input
                            id="cc-current"
                            type={inputType}
                            autoComplete="current-password"
                            value={currentPassword}
                            onChange={(event) => setCurrentPassword(event.target.value)}
                            required
                        />
                    </div>

                    <div className="ui-field ui-field-wide">
                        <label htmlFor="cc-username">User ID</label>
                        <input
                            id="cc-username"
                            type="text"
                            autoCapitalize="none"
                            spellCheck="false"
                            maxLength={30}
                            value={newUsername}
                            onChange={(event) => setNewUsername(event.target.value)}
                        />
                        <span className="ui-muted">
                            4 to 30 characters: lowercase letters, numbers, dots, dashes or underscores.
                        </span>
                    </div>

                    <div className="ui-field">
                        <label htmlFor="cc-new">
                            New password{forced ? "" : " (leave empty to keep the current one)"}
                        </label>
                        <input
                            id="cc-new"
                            type={inputType}
                            autoComplete="new-password"
                            value={newPassword}
                            onChange={(event) => setNewPassword(event.target.value)}
                            required={forced}
                        />
                    </div>

                    <div className="ui-field">
                        <label htmlFor="cc-confirm">Confirm new password</label>
                        <input
                            id="cc-confirm"
                            type={inputType}
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(event) => setConfirmPassword(event.target.value)}
                            required={forced}
                        />
                    </div>

                    <label className="ui-checkbox ui-field-wide">
                        <input
                            type="checkbox"
                            checked={showPasswords}
                            onChange={(event) => setShowPasswords(event.target.checked)}
                        />
                        <span>Show passwords</span>
                    </label>

                </div>

                <p className="ui-muted pt-rules">
                    Password: at least 8 characters, with at least one letter and one number.
                </p>

                <div className="ui-actions">
                    <button
                        type="submit"
                        className="ui-btn ui-btn-primary"
                        disabled={saving}
                    >
                        {saving ? "Saving..." : forced ? "Save and continue" : "Save changes"}
                    </button>
                </div>

            </form>

        </div>
    );
}

export default ChangeCredentials;
