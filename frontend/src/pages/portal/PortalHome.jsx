import { Navigate } from "react-router-dom";

import { homeFor, usePortal } from "../../context/PortalContext";

import "../../components/ui.css";

// /portal sends people to the right place
function PortalHome() {

    const { account, loading } = usePortal();

    if (loading) {
        return <p className="ui-status">Loading...</p>;
    }

    if (!account) {
        return <Navigate to="/portal/login" replace />;
    }

    return (
        <Navigate
            to={account.must_change_credentials ? "/portal/change-credentials" : homeFor(account)}
            replace
        />
    );
}

export default PortalHome;
