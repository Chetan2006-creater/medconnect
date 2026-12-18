const { supabaseAdmin, createAuthClient } = require("../config/supabaseAdmin");

const authClient = createAuthClient();

const fail = (res, status, message, code) =>
    res.status(status).json({ success: false, message, ...(code ? { code } : {}) });

// Protects an endpoint for logged-in staff.
//   requireStaff({ types: ["hospital_admin"] })
// By default, accounts that still must change their first password are
// turned away; the change-credentials endpoint opts in with allowMustChange.
const requireStaff = ({ types, allowMustChange = false } = {}) =>
    async (req, res, next) => {

        try {

            if (!supabaseAdmin) {
                return fail(res, 503, "The staff portal is not set up on the server yet.");
            }

            const header = req.headers.authorization || "";
            const token = header.startsWith("Bearer ") ? header.slice(7) : null;

            if (!token) {
                return fail(res, 401, "Please log in.");
            }

            const { data: authData, error: authError } =
                await authClient.auth.getUser(token);

            if (authError || !authData?.user) {
                return fail(res, 401, "Your session has expired. Please log in again.");
            }

            const { data: userRow } = await supabaseAdmin
                .from("users")
                .select("id, full_name")
                .eq("auth_id", authData.user.id)
                .maybeSingle();

            if (!userRow) {
                return fail(res, 403, "This account cannot use the staff portal.");
            }

            const { data: account } = await supabaseAdmin
                .from("staff_accounts")
                .select("username, account_type, hospital_id, must_change_credentials, is_active")
                .eq("user_id", userRow.id)
                .maybeSingle();

            if (!account || !account.is_active) {
                return fail(res, 403, "This account cannot use the staff portal.");
            }

            if (types && !types.includes(account.account_type)) {
                return fail(res, 403, "You do not have permission to do this.");
            }

            if (account.must_change_credentials && !allowMustChange) {
                return fail(
                    res,
                    403,
                    "Please set your own password before continuing.",
                    "MUST_CHANGE_CREDENTIALS"
                );
            }

            let hospitalId = account.hospital_id;

            if (account.account_type === "hospital_admin") {

                const { data: links } = await supabaseAdmin
                    .from("hospital_admins")
                    .select("hospital_id")
                    .eq("user_id", userRow.id)
                    .order("created_at", { ascending: true });

                hospitalId = links?.[0]?.hospital_id || null;

                if (!hospitalId) {
                    return fail(res, 403, "This account is not linked to a hospital.");
                }
            }

            req.staff = {
                userId: userRow.id,
                authId: authData.user.id,
                fullName: userRow.full_name,
                username: account.username,
                accountType: account.account_type,
                hospitalId,
                mustChange: account.must_change_credentials
            };

            return next();

        } catch (error) {
            console.error("Staff auth error:", error.message);
            return fail(res, 500, "Internal server error");
        }
    };

module.exports = { requireStaff };
