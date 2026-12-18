
const express = require("express");

const {
    getHospitals,
    getHospitalById,
    searchHospitals
} = require("../controllers/hospital.controller");

const router = express.Router();

// Search must come before /:id
router.get("/search", searchHospitals);

// GET all hospitals
router.get("/", getHospitals);

// GET hospital by ID
router.get("/:id", getHospitalById);

module.exports = router;
