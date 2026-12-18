import { Outlet } from "react-router-dom";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";

import "./MainLayout.css";


// Navbar + page content + footer, shared by every main page
function MainLayout() {

    return (
        <div className="app-shell">

            <Navbar />

            <main className="app-main">
                <Outlet />
            </main>

            <Footer />

        </div>
    );
}

export default MainLayout;
