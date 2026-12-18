import {
    createContext,
    useContext,
    useEffect,
    useState
} from "react";

import { supabase } from "../services/supabase";

const AuthContext = createContext(null);


export const AuthProvider = ({ children }) => {

    const [session, setSession] = useState(null);

    const [user, setUser] = useState(null);

    const [loading, setLoading] = useState(true);


    // ==========================================
    // GET APPLICATION USER
    // ==========================================

    const loadUserProfile = async (authUser) => {

        if (!authUser) {
            setUser(null);
            return;
        }

        const {
            data,
            error
        } = await supabase
            .from("users")
            .select("*")
            .eq("auth_id", authUser.id)
            .single();

        if (error) {
            console.error(
                "Failed to load user profile:",
                error
            );

            setUser(null);
            return;
        }

        setUser(data);
    };


    // ==========================================
    // INITIAL SESSION
    // ==========================================

    useEffect(() => {

        const initializeAuth = async () => {

            const {
                data: {
                    session
                }
            } = await supabase.auth.getSession();

            setSession(session);

            if (session?.user) {
                await loadUserProfile(session.user);
            }

            setLoading(false);
        };


        initializeAuth();


        // ======================================
        // AUTH STATE LISTENER
        // ======================================

        const {
            data: {
                subscription
            }
        } = supabase.auth.onAuthStateChange(
            async (_event, session) => {

                setSession(session);

                if (session?.user) {
                    await loadUserProfile(
                        session.user
                    );
                } else {
                    setUser(null);
                }

                setLoading(false);
            }
        );


        return () => {
            subscription.unsubscribe();
        };

    }, []);


    const value = {
        session,
        user,
        loading,
        isAuthenticated: !!session
    };


    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};


// ==========================================
// CUSTOM HOOK
// ==========================================

export const useAuth = () => {

    const context = useContext(AuthContext);

    if (!context) {
        throw new Error(
            "useAuth must be used inside AuthProvider"
        );
    }

    return context;
};