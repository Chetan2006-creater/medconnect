import { Navigate } from "react-router-dom";

import { homeFor, usePortal } from "../../context/PortalContext";

import "../ui.css";


// Only lets the right kind of staff member open a portal page.
//   <PortalGuard type="hospital_admin">...</PortalGuard>
// Staff who still have a first-time password are sent to change it first.
// This only controls what is shown; the server and database enforce access.
function PortalGuard({ type, allowChangeCredentials = false, children }) {

    const { account, loading } = usePortal();

    if (loading) {
        return <p className="ui-status">Loading...</p>;
    }

    if (!account) {
        return <Navigate to="/portal/login" replace />;
    }

    if (account.must_change_credentials && !allowChangeCredentials) {
        return <Navigate to="/portal/change-credentials" replace />;
    }

    if (type && account.account_type !== type) {
        return <Navigate to={homeFor(account)} replace />;
    }

    return children;
}

export default PortalGuard;
