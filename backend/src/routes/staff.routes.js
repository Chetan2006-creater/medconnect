const express = require("express");
const rateLimit = require("express-rate-limit");

const { requireStaff } = require("../middleware/staffAuth");
const controller = require("../controllers/staff.controller");

const router = express.Router();

// Slows down password guessing. Successful logins are not counted.
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    skipSuccessfulRequests: true,
    message: {
        success: false,
        message: "Too many login attempts. Please wait 15 minutes and try again."
    }
});

const credentialsLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: {
        success: false,
        message: "Too many attempts. Please wait a few minutes and try again."
    }
});

const hospitalOnly = requireStaff({ types: ["hospital_admin"] });


// ---------- everyone on the staff portal ----------

// POST /api/staff/login
router.post("/login", loginLimiter, controller.login);

// POST /api/staff/change-credentials  (also allowed on the very first login)
router.post(
    "/change-credentials",
    credentialsLimiter,
    requireStaff({ allowMustChange: true }),
    controller.changeCredentials
);


// ---------- hospital accounts only ----------

router.get("/hospital/options", hospitalOnly, controller.getOptions);
router.get("/hospital/doctors", hospitalOnly, controller.listDoctors);
router.post("/hospital/doctors", hospitalOnly, controller.createDoctor);
router.patch("/hospital/doctors/:doctorId", hospitalOnly, controller.updateDoctor);

router.post(
    "/hospital/doctors/:doctorId/reset-password",
    hospitalOnly,
    controller.resetDoctorPassword
);

router.post(
    "/hospital/doctors/:doctorId/set-active",
    hospitalOnly,
    controller.setDoctorActive
);

router.post(
    "/hospital/doctors/:doctorId/create-login",
    hospitalOnly,
    controller.createDoctorLogin
);

module.exports = router;
