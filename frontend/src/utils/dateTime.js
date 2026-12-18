// Times in this app are India time (the database checks them in IST)

export const getIndiaNow = () => {

    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
    }).formatToParts(new Date());

    const get = (type) => parts.find((part) => part.type === type).value;

    return {
        date: `${get("year")}-${get("month")}-${get("day")}`,
        time: `${get("hour")}:${get("minute")}`
    };
};

// "2026-12-04" -> "Fri, 4 Dec 2026"
export const formatDate = (dateString) => {

    if (!dateString) {
        return "";
    }

    const [year, month, day] = dateString.slice(0, 10).split("-").map(Number);

    return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric"
    });
};

// "10:00:00" -> "10:00"
export const formatTime = (time) => (time ? time.slice(0, 5) : "");

export const calculateAge = (dateOfBirth) => {

    if (!dateOfBirth) {
        return null;
    }

    const [year, month, day] = dateOfBirth.slice(0, 10).split("-").map(Number);
    const today = new Date();

    let age = today.getFullYear() - year;

    const hadBirthday =
        today.getMonth() + 1 > month ||
        (today.getMonth() + 1 === month && today.getDate() >= day);

    if (!hadBirthday) {
        age -= 1;
    }

    return age >= 0 ? age : null;
};

export const formatFileSize = (bytes) => {

    if (!bytes && bytes !== 0) {
        return "";
    }

    if (bytes < 1024 * 1024) {
        return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};
