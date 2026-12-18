const hospitalRoutes = require("./routes/hospital.routes");
const chatRoutes = require("./routes/chat.routes");
const staffRoutes = require("./routes/staff.routes");
const config = require("./config/environment");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const app = express();

// The hosting service puts a proxy in front of the app. Trust it, so the
// rate limiter sees each visitor's real address instead of the proxy's
// (otherwise every visitor would share one limit).
app.set("trust proxy", 1);

// Security middleware
app.use(helmet());

// Allow frontend to communicate with backend
// FRONTEND_URL can hold one address or several, separated by commas
const allowedOrigins = (config.frontendUrl || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

if (allowedOrigins.length === 0 && process.env.NODE_ENV === "production") {
    console.warn("FRONTEND_URL is not set: the API accepts requests from any website.");
}

app.use(cors(allowedOrigins.length > 0 ? { origin: allowedOrigins } : undefined));

// Parse JSON request bodies
app.use(express.json({ limit: "20kb" }));

// Basic API rate limiting
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: {
        success: false,
        message: "Too many requests. Please try again later."
    }
});

app.use("/api", apiLimiter);


// ==========================================
// HEALTH CHECK
// ==========================================

app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "MediConnect API is running",
        timestamp: new Date().toISOString()
    });
});


// ==========================================
// ROOT
// ==========================================

app.get("/", (req, res) => {
    res.json({
        success: true,
        message: "Welcome to MediConnect API"
    });
});

// ==========================================
// ROUTES
// ==========================================

app.use("/api/hospitals", hospitalRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/staff", staffRoutes);


// ==========================================
// 404 HANDLER
// ==========================================

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "API route not found"
    });
});


// ==========================================
// ERROR HANDLER
// ==========================================

app.use((err, req, res, next) => {
    console.error(err);

    res.status(500).json({
        success: false,
        message: "Internal server error"
    });
});


module.exports = app;