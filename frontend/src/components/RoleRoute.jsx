import { Navigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext";

import "./ui.css";


// Only lets people with one of the given roles open the page.
//   <RoleRoute roles={["patient"]}> ... </RoleRoute>
// This only controls what is shown. The database enforces who can
// actually read or change data.
function RoleRoute({ roles, children }) {

    const { loading, isAuthenticated, user } = useAuth();

    if (loading) {
        return <p className="ui-status">Loading...</p>;
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    // Signed in, but the profile row has not arrived yet
    if (!user) {
        return <p className="ui-status">Loading your account...</p>;
    }

    if (!roles.includes(user.role)) {
        return <Navigate to="/" replace />;
    }

    return children;
}

export default RoleRoute;
