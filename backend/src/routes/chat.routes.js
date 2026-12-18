const express = require("express");
const rateLimit = require("express-rate-limit");

const { chat } = require("../controllers/chat.controller");

const router = express.Router();

// Stricter limit than the rest of the API: every request costs money
const chatLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 20,
    message: {
        success: false,
        message: "You are sending messages too quickly. Please wait a few minutes."
    }
});

// POST /api/chat
router.post("/", chatLimiter, chat);

module.exports = router;



