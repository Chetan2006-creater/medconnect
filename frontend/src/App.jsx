import { useEffect } from "react";

import {
    BrowserRouter,
    Routes,
    Route,
    Navigate,
    Outlet,
    useLocation
} from "react-router-dom";

import MainLayout from "./layouts/MainLayout";
import { useAuth } from "./context/AuthContext";

import Home from "./pages/Home";
import Hospitals from "./pages/Hospitals";
import HospitalDetails from "./pages/HospitalDetails";
import MyAppointments from "./pages/MyAppointments";
import Emergency from "./pages/Emergency";
import Insurance from "./pages/Insurance";
import NotFound from "./pages/NotFound";
import MyRecords from "./pages/MyRecords";
import StaffDashboard from "./pages/StaffDashboard";
import PatientDetail from "./pages/PatientDetail";

import { PortalProvider } from "./context/PortalContext";
import PortalShell from "./components/portal/PortalShell";
import PortalGuard from "./components/portal/PortalGuard";
import PortalHome from "./pages/portal/PortalHome";
import PortalLogin from "./pages/portal/PortalLogin";
import ChangeCredentials from "./pages/portal/ChangeCredentials";
import HospitalDoctors from "./pages/portal/HospitalDoctors";
import DoctorForm from "./pages/portal/DoctorForm";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Profile from "./pages/Profile";

import ChatWidget from "./components/ChatWidget";
import RoleRoute from "./components/RoleRoute";


// Start each new page at the top (the browser does not do this for us)
function ScrollToTop() {

    const { pathname } = useLocation();

    useEffect(() => {
        window.scrollTo(0, 0);
    }, [pathname]);

    return null;
}


// The health assistant is for patients, so it is hidden in the staff portal
function PatientChat() {

    const { pathname } = useLocation();

    return pathname.startsWith("/portal") ? null : <ChatWidget />;
}


// Doctors and hospitals use the staff portal only. If one of them reaches the
// patient site, send them to the portal.
function PatientSiteOnly() {

    const { user } = useAuth();

    if (user && (user.role === "doctor" || user.role === "hospital_admin")) {
        return <Navigate to="/portal" replace />;
    }

    return <Outlet />;
}


function App() {

    return (

        <BrowserRouter>

            <ScrollToTop />

            <Routes>

                {/* Patient site (staff accounts are sent to the portal) */}
                <Route element={<PatientSiteOnly />}>

                {/* Pages with the shared navbar and footer */}
                <Route element={<MainLayout />}>

                    <Route path="/" element={<Home />} />
                    <Route path="/hospitals" element={<Hospitals />} />
                    <Route path="/hospitals/:id" element={<HospitalDetails />} />
                    <Route path="/appointments" element={<MyAppointments />} />
                    <Route path="/emergency" element={<Emergency />} />
                    <Route path="/insurance" element={<Insurance />} />

                    <Route
                        path="/records"
                        element={
                            <RoleRoute roles={["patient"]}>
                                <MyRecords />
                            </RoleRoute>
                        }
                    />

                    {/* The doctor / hospital dashboards moved to the staff portal */}
                    <Route path="/staff/*" element={<Navigate to="/portal" replace />} />

                    <Route path="*" element={<NotFound />} />

                </Route>

                <Route path="/profile" element={<Profile />} />

                </Route>

                {/* Staff portal: its own look, no patient navbar or chatbot */}
                <Route
                    path="/portal"
                    element={
                        <PortalProvider>
                            <Outlet />
                        </PortalProvider>
                    }
                >
                    <Route path="login" element={<PortalLogin />} />

                    <Route element={<PortalShell />}>

                        <Route index element={<PortalHome />} />

                        <Route
                            path="change-credentials"
                            element={
                                <PortalGuard allowChangeCredentials>
                                    <ChangeCredentials />
                                </PortalGuard>
                            }
                        />

                        <Route
                            path="account"
                            element={
                                <PortalGuard>
                                    <ChangeCredentials />
                                </PortalGuard>
                            }
                        />

                        {/* Hospital */}
                        <Route
                            path="hospital"
                            element={
                                <PortalGuard type="hospital_admin">
                                    <HospitalDoctors />
                                </PortalGuard>
                            }
                        />
                        <Route
                            path="hospital/doctors/new"
                            element={
                                <PortalGuard type="hospital_admin">
                                    <DoctorForm />
                                </PortalGuard>
                            }
                        />
                        <Route
                            path="hospital/doctors/:doctorId"
                            element={
                                <PortalGuard type="hospital_admin">
                                    <DoctorForm />
                                </PortalGuard>
                            }
                        />
                        <Route
                            path="hospital/appointments"
                            element={
                                <PortalGuard type="hospital_admin">
                                    <StaffDashboard />
                                </PortalGuard>
                            }
                        />
                        <Route
                            path="hospital/patients/:patientId"
                            element={
                                <PortalGuard type="hospital_admin">
                                    <PatientDetail />
                                </PortalGuard>
                            }
                        />

                        {/* Doctor */}
                        <Route
                            path="doctor"
                            element={
                                <PortalGuard type="doctor">
                                    <StaffDashboard />
                                </PortalGuard>
                            }
                        />
                        <Route
                            path="doctor/patients/:patientId"
                            element={
                                <PortalGuard type="doctor">
                                    <PatientDetail />
                                </PortalGuard>
                            }
                        />

                    </Route>

                </Route>

                {/* Pages with their own layout */}
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />

            </Routes>

            <PatientChat />

        </BrowserRouter>

    );
}

export default App;
