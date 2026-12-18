const crypto = require("crypto");

const config = require("../config/environment");
const { supabaseAdmin } = require("../config/supabaseAdmin");

// Creates the Supabase login for a staff member.
// "account_type" goes in app_metadata, which only the server can set,
// so nobody can make themselves a doctor by signing up.
const createAuthAccount = async ({ type, fullName, phone, password }) => {

    const prefix = type === "doctor" ? "doc" : "hosp";
    const internalEmail = `${prefix}-${crypto.randomUUID()}@${config.staffEmailDomain}`;

    const { data, error } = await supabaseAdmin.auth.admin.createUser({
        email: internalEmail,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, phone: phone || "" },
        app_metadata: { account_type: type }
    });

    if (error || !data?.user) {
        const failure = new Error(error?.message || "Could not create the login.");
        failure.cause = error;
        throw failure;
    }

    return { authId: data.user.id, internalEmail };
};

// Best effort clean-up when a later step fails
const deleteAuthAccount = async (authId) => {

    try {
        await supabaseAdmin.auth.admin.deleteUser(authId);
    } catch (error) {
        console.error("Could not clean up auth account:", error.message);
    }
};

module.exports = { createAuthAccount, deleteAuthAccount };
