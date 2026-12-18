import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";

import { usePortal } from "../../context/PortalContext";
import { portalLogout } from "../../services/portalService";

import "../ui.css";
import "../../pages/portal/Portal.css";


// Header and frame for every staff portal page
function PortalShell() {

    const { account } = usePortal();
    const navigate = useNavigate();

    const ready = account && !account.must_change_credentials;

    const handleLogout = async () => {
        await portalLogout();
        navigate("/portal/login", { replace: true });
    };

    return (
        <div className="pt-shell">

            <header className="pt-header">

                <div className="pt-header-inner">

                    <Link to="/portal" className="pt-brand">
                        Medi<span>Connect</span>
                        <small>Staff Portal</small>
                    </Link>

                    {ready && (
                        <nav className="pt-nav">

                            {account.account_type === "hospital_admin" ? (
                                <>
                                    <NavLink to="/portal/hospital" end>Doctors</NavLink>
                                    <NavLink to="/portal/hospital/appointments">Appointments</NavLink>
                                </>
                            ) : (
                                <NavLink to="/portal/doctor">My appointments</NavLink>
                            )}

                            <NavLink to="/portal/account">Account</NavLink>

                        </nav>
                    )}

                    <div className="pt-user">

                        {account && (
                            <span className="pt-user-name">
                                {account.username}
                                {account.hospital_name ? ` · ${account.hospital_name}` : ""}
                            </span>
                        )}

                        {account && (
                            <button
                                type="button"
                                className="ui-btn ui-btn-light"
                                onClick={handleLogout}
                            >
                                Log out
                            </button>
                        )}

                    </div>

                </div>

            </header>

            <main className="pt-main">
                <Outlet />
            </main>

        </div>
    );
}

export default PortalShell;
