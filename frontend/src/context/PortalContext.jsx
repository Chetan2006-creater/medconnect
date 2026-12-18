import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState
} from "react";

import { useAuth } from "./AuthContext";
import { getMyStaffAccount } from "../services/portalService";

const PortalContext = createContext(null);

// Where each kind of staff member lands after logging in
export const homeFor = (account) =>
    account?.account_type === "doctor" ? "/portal/doctor" : "/portal/hospital";


export function PortalProvider({ children }) {

    const { session, loading: authLoading } = useAuth();

    const [account, setAccount] = useState(null);
    const [loading, setLoading] = useState(true);

    const refresh = useCallback(async () => {

        try {
            const data = await getMyStaffAccount();
            setAccount(data);
            return data;

        } catch {
            setAccount(null);
            return null;

        } finally {
            setLoading(false);
        }

    }, []);

    const userId = session?.user?.id;

    useEffect(() => {

        if (authLoading) {
            return;
        }

        if (!userId) {
            setAccount(null);
            setLoading(false);
            return;
        }

        setLoading(true);
        refresh();

    }, [authLoading, userId, refresh]);

    const value = useMemo(
        () => ({ account, loading: loading || authLoading, refresh }),
        [account, loading, authLoading, refresh]
    );

    return (
        <PortalContext.Provider value={value}>
            {children}
        </PortalContext.Provider>
    );
}

export const usePortal = () => useContext(PortalContext);
