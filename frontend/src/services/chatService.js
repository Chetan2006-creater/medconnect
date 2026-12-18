const API_URL =
    import.meta.env.VITE_API_URL || "http://localhost:5000/api";

// ============================================
// SEND A CONVERSATION TO THE HEALTH ASSISTANT
// messages: [{ role: "user" | "assistant", content: string }]
// Returns: { reply, urgency, suggested_department }
// ============================================

export const sendChatMessage = async (messages) => {

    let response;

    try {
        response = await fetch(`${API_URL}/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ messages })
        });
    } catch {
        throw new Error(
            "Could not reach the server. Check your connection and try again."
        );
    }

    let result = {};

    try {
        result = await response.json();
    } catch {
        // Non-JSON error page; handled below
    }

    if (!response.ok || !result.success) {
        throw new Error(
            result.message ||
            "The health assistant is having trouble right now."
        );
    }

    return result.data;
};
