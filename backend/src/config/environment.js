require("dotenv").config();

const config = {
    port: process.env.PORT || 5000,

    supabaseUrl: process.env.SUPABASE_URL,
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY,

    // SECRET. Lets the server create and manage staff logins.
    // Only ever put this in backend/.env, never in the frontend.
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,

    // Private, never-shown address given to staff logins (no mail is sent to it)
    staffEmailDomain: process.env.STAFF_EMAIL_DOMAIN || "staff.mediconnect.invalid",

    // Optional: the API still runs without these.
    // The health assistant simply reports itself as unavailable.
    groqApiKey: process.env.GROQ_API_KEY,
    chatModel: process.env.GROQ_MODEL || "openai/gpt-oss-20b",

    // Optional: lock CORS to your frontend (e.g. https://mediconnect.vercel.app)
    frontendUrl: process.env.FRONTEND_URL
};

if (!config.supabaseUrl) {
    throw new Error("SUPABASE_URL is missing in .env");
}

if (!config.supabaseAnonKey) {
    throw new Error("SUPABASE_ANON_KEY is missing in .env");
}

module.exports = config;