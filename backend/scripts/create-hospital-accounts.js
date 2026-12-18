// Creates the login (user ID + temporary password) for each hospital.
//
//   npm run seed:hospitals
//       Creates a login for every hospital that has none yet.
//       User IDs and passwords are generated, and the list is written to
//       scripts/output/hospital-credentials-<time>.csv  (hand these out).
//
//   npm run seed:hospitals -- --csv scripts/hospital_accounts.csv
//       Uses the user IDs and passwords YOU choose.
//       CSV columns:  hospital_name,username,password
//       (see scripts/hospital_accounts.sample.csv)
//
// Every hospital must change its password at its first login, and may
// choose a new user ID at that time.
//
// Needs SUPABASE_SERVICE_ROLE_KEY in backend/.env.

const fs = require("fs");
const path = require("path");

const { supabaseAdmin: admin } = require("../src/config/supabaseAdmin");
const {
    createAuthAccount,
    deleteAuthAccount
} = require("../src/services/staffAccounts.service");
const {
    validateUsername,
    validatePassword,
    normalizeUsername,
    generatePassword
} = require("../src/utils/staffValidation");


// ---------- tiny CSV reader (handles "quoted, values") ----------

const parseCsvLine = (line) => {

    const cells = [];
    let current = "";
    let quoted = false;

    for (let i = 0; i < line.length; i += 1) {

        const char = line[i];

        if (char === '"') {
            if (quoted && line[i + 1] === '"') {
                current += '"';
                i += 1;
            } else {
                quoted = !quoted;
            }
        } else if (char === "," && !quoted) {
            cells.push(current.trim());
            current = "";
        } else {
            current += char;
        }
    }

    cells.push(current.trim());
    return cells;
};

const readCsv = (file) =>
    fs.readFileSync(file, "utf8")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith("#"))
        .map(parseCsvLine);

const csvCell = (value) => `"${String(value).replace(/"/g, '""')}"`;

const slug = (text) =>
    text
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 22)
        .replace(/-+$/g, "");


const main = async () => {

    if (!admin) {
        console.error("SUPABASE_SERVICE_ROLE_KEY is missing in backend/.env");
        process.exit(1);
    }

    const csvIndex = process.argv.indexOf("--csv");
    const csvFile = csvIndex !== -1 ? process.argv[csvIndex + 1] : null;

    const { data: hospitals, error } = await admin
        .from("hospitals")
        .select("id, name")
        .order("name");

    if (error) {
        throw new Error(`Could not read hospitals: ${error.message}`);
    }

    const { data: existingAccounts } = await admin
        .from("staff_accounts")
        .select("username, hospital_id, account_type");

    const usedUsernames = new Set((existingAccounts || []).map((a) => a.username));
    const hospitalsWithLogin = new Set(
        (existingAccounts || [])
            .filter((a) => a.account_type === "hospital_admin")
            .map((a) => a.hospital_id)
    );

    // ---------- decide who gets which login ----------

    const plan = [];

    if (csvFile) {

        const rows = readCsv(path.resolve(csvFile));

        // Skip a header row if there is one
        const dataRows = /hospital/i.test(rows[0]?.[0] || "") && /user/i.test(rows[0]?.[1] || "")
            ? rows.slice(1)
            : rows;

        for (const [hospitalName, rawUsername, password] of dataRows) {

            const hospital = hospitals.find(
                (item) => item.name.toLowerCase() === (hospitalName || "").toLowerCase()
            );

            if (!hospital) {
                console.error(`SKIPPED  "${hospitalName}": no hospital with exactly this name.`);
                continue;
            }

            plan.push({
                hospital,
                username: normalizeUsername(rawUsername),
                password
            });
        }

    } else {

        for (const hospital of hospitals) {

            if (hospitalsWithLogin.has(hospital.id)) {
                continue;
            }

            let username = `${slug(hospital.name) || "hospital"}-admin`.slice(0, 28);
            let counter = 2;

            while (usedUsernames.has(username) || plan.some((p) => p.username === username)) {
                username = `${username.slice(0, 25)}-${counter}`;
                counter += 1;
            }

            plan.push({ hospital, username, password: generatePassword(12) });
        }
    }

    if (plan.length === 0) {
        console.log("Nothing to do: every hospital already has a login.");
        return;
    }

    // ---------- create them ----------

    const created = [];

    for (const item of plan) {

        const label = `${item.hospital.name} (${item.username})`;

        const problem =
            validateUsername(item.username) || validatePassword(item.password);

        if (problem) {
            console.error(`SKIPPED  ${label}: ${problem}`);
            continue;
        }

        if (usedUsernames.has(item.username)) {
            console.error(`SKIPPED  ${label}: that user ID is already in use.`);
            continue;
        }

        if (hospitalsWithLogin.has(item.hospital.id)) {
            console.error(`SKIPPED  ${label}: this hospital already has a login.`);
            continue;
        }

        let account;

        try {
            account = await createAuthAccount({
                type: "hospital_admin",
                fullName: `${item.hospital.name} Admin`,
                phone: "",
                password: item.password
            });
        } catch (err) {
            console.error(`FAILED   ${label}: ${err.message}`);
            continue;
        }

        const { error: rpcError } = await admin.rpc("staff_register_hospital_admin", {
            p_auth_id: account.authId,
            p_hospital_id: item.hospital.id,
            p_username: item.username,
            p_internal_email: account.internalEmail
        });

        if (rpcError) {
            await deleteAuthAccount(account.authId);
            console.error(`FAILED   ${label}: ${rpcError.message}`);
            continue;
        }

        usedUsernames.add(item.username);
        hospitalsWithLogin.add(item.hospital.id);
        created.push(item);

        console.log(`CREATED  ${label}`);
    }

    // ---------- save the credentials (generated mode only) ----------

    if (!csvFile && created.length > 0) {

        const folder = path.join(__dirname, "output");
        fs.mkdirSync(folder, { recursive: true });

        const file = path.join(
            folder,
            `hospital-credentials-${new Date().toISOString().replace(/[:.]/g, "-")}.csv`
        );

        const lines = [
            "hospital_name,username,temporary_password",
            ...created.map((item) =>
                [item.hospital.name, item.username, item.password].map(csvCell).join(",")
            )
        ];

        fs.writeFileSync(file, `${lines.join("\n")}\n`);

        console.log(`\nSaved the user IDs and temporary passwords to:\n  ${file}`);
        console.log("Give each hospital its own row, then delete this file.");
    }

    console.log(`\nDone. ${created.length} hospital login(s) created.`);
};

main().catch((err) => {
    console.error(err.message);
    process.exit(1);
});
