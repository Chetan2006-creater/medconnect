const { createClient } = require("@supabase/supabase-js");
const config = require("./environment");

// Full-access client for the staff portal. It bypasses row-level security,
// so it is used ONLY on the server, and only after checking who is asking.
// It is null when SUPABASE_SERVICE_ROLE_KEY is not set, and the staff
// portal then reports itself as not configured.
const supabaseAdmin = config.supabaseServiceRoleKey
    ? createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false }
    })
    : null;

// A throwaway client used only to check passwords and read sessions
const createAuthClient = () =>
    createClient(config.supabaseUrl, config.supabaseAnonKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false
        }
    });

module.exports = { supabaseAdmin, createAuthClient };
