const crypto = require("crypto");

const USERNAME_REGEX = /^[a-z0-9][a-z0-9._-]{3,29}$/;
const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME_REGEX = /^([01]\d|2[0-3]):(00|30)$/;

const isUuid = (value) => typeof value === "string" && UUID_REGEX.test(value);

const normalizeUsername = (value) =>
    typeof value === "string" ? value.trim().toLowerCase() : "";

// Returns an error message, or null when the user ID is fine
const validateUsername = (username) =>
    USERNAME_REGEX.test(username)
        ? null
        : "User ID must be 4 to 30 characters: lowercase letters, numbers, dots, dashes or underscores, starting with a letter or number.";

const validatePassword = (password) => {

    if (typeof password !== "string" || password.length === 0) {
        return "Password is required.";
    }

    if (password.length < 8) {
        return "Password must be at least 8 characters.";
    }

    if (password.length > 72) {
        return "Password must be 72 characters or fewer.";
    }

    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
        return "Password must contain at least one letter and one number.";
    }

    return null;
};

// Readable temporary password, e.g. "kT7mQ2xPw9Rb" (no look-alike characters)
const generatePassword = (length = 12) => {

    const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
    const digits = "23456789";
    const all = letters + digits;

    const pick = (set) => set[crypto.randomInt(set.length)];

    const chars = [pick(letters), pick(digits)];

    while (chars.length < length) {
        chars.push(pick(all));
    }

    // Shuffle so the letter and digit are not always first
    for (let i = chars.length - 1; i > 0; i -= 1) {
        const j = crypto.randomInt(i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }

    return chars.join("");
};

const toMinutes = (time) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
};

// Weekly schedule: [{ day: 0-6 (0 = Sunday), start: "09:00", end: "13:00" }]
// Returns { error } or { value } (cleaned and sorted)
const validateAvailability = (list) => {

    if (!Array.isArray(list) || list.length === 0) {
        return { error: "Add at least one weekly availability window." };
    }

    if (list.length > 28) {
        return { error: "Too many availability windows (maximum 28)." };
    }

    const cleaned = [];

    for (const item of list) {

        const day = Number(item?.day);
        const start = item?.start;
        const end = item?.end;

        if (!Number.isInteger(day) || day < 0 || day > 6) {
            return { error: "Each availability window needs a valid day." };
        }

        if (!TIME_REGEX.test(start) || !TIME_REGEX.test(end)) {
            return { error: "Times must be on the hour or half hour, like 09:00 or 09:30." };
        }

        if (toMinutes(end) <= toMinutes(start)) {
            return { error: "Each window must end after it starts." };
        }

        cleaned.push({ day, start, end });
    }

    cleaned.sort(
        (a, b) => a.day - b.day || toMinutes(a.start) - toMinutes(b.start)
    );

    for (let i = 1; i < cleaned.length; i += 1) {

        const previous = cleaned[i - 1];
        const current = cleaned[i];

        if (
            previous.day === current.day &&
            toMinutes(current.start) < toMinutes(previous.end)
        ) {
            return { error: "Availability windows on the same day cannot overlap." };
        }
    }

    return { value: cleaned };
};

module.exports = {
    isUuid,
    normalizeUsername,
    validateUsername,
    validatePassword,
    generatePassword,
    validateAvailability
};
