# MediConnect

Find hospitals near you, compare services and prices, book doctors, keep your
medical records, and get general health guidance. Hospitals and doctors have
their own staff portal.

## What it does

**Patients**
- Search hospitals by name, department or service; filter by distance and facilities
- Hospital pages with departments, services with prices, doctors and live availability
- Book and cancel appointments (30-minute slots)
- Upload reports, keep a health profile, read doctor notes and prescriptions
- Emergency page, health insurance guide, and a health assistant chatbot

**Hospitals and doctors** (staff portal at `/portal`)
- Log in with a user ID and password; the first login forces a new password
- Hospitals add, edit, deactivate doctors and set their weekly schedule
- Doctors see their appointments and the patients who booked them, with reports
  the patient chose to share, and write consultation notes and prescriptions

## Tech

| Part | Technology |
|---|---|
| Frontend | React 19, Vite, React Router, Leaflet maps |
| Backend | Node.js, Express 5 |
| Database, auth, file storage | Supabase (PostgreSQL with row-level security) |
| Health assistant | Groq API |

## Project layout

```
backend/     Express API (health assistant, staff portal)
frontend/    React app (patient site and /portal)
database/    SQL migrations, seeds and maintenance scripts
```

## Run it locally

You need Node.js 20 or newer and a Supabase project.

1. **Database.** In the Supabase SQL Editor, run in this order:
   1. `database/schema.sql` (base tables) and `database/migrations/001_auth_trigger.sql`
   2. `database/migrations/002_security_and_booking_foundation.sql`
   3. `database/migrations/004_booking_functions.sql`
   4. `database/migrations/005_medical_records_and_staff_access.sql`
   5. `database/migrations/008_staff_portal.sql`
   6. Optional demo doctors: `database/seeds/007_synthetic_doctors.sql`
2. **Backend.**
   ```
   cd backend
   cp .env.example .env      # then fill in the values
   npm install
   npm run dev               # http://localhost:5000
   ```
3. **Frontend.**
   ```
   cd frontend
   cp .env.example .env      # then fill in the values
   npm install
   npm run dev               # http://localhost:5173
   ```
4. **Hospital logins.** Put each hospital's user ID and password in
   `backend/scripts/hospital_accounts.csv` (see the `.sample.csv` next to it), then
   ```
   cd backend
   npm run seed:hospitals -- --csv scripts/hospital_accounts.csv
   ```
   Hospitals log in at `/portal` and must choose their own password.

## Environment variables

**backend/.env**

| Name | Purpose |
|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Your Supabase project |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret.** Lets the server create staff logins. Never expose it |
| `GROQ_API_KEY`, `GROQ_MODEL` | Health assistant (model is optional) |
| `FRONTEND_URL` | Allowed website address(es) for CORS, comma-separated |
| `PORT` | Set automatically by most hosts |

**frontend/.env**

| Name | Purpose |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Your Supabase project (public values) |
| `VITE_API_URL` | Backend address ending in `/api` |

Real `.env` files are git-ignored. Only the `.env.example` templates are committed.

## Deploying

- **Backend:** any Node host (for example Render). Root directory `backend`,
  build `npm install`, start `npm start`, health check `/api/health`.
- **Frontend:** any static host (for example Vercel). Root directory `frontend`,
  build `npm run build`, output `dist`. `frontend/vercel.json` makes direct links such as
  `/portal/login` work.
- In Supabase, set **Authentication > URL Configuration** to the deployed frontend address.

## Notes

- Health data is sensitive. Before real use, add a privacy policy and patient consent text.
- The sample and synthetic doctors are demo data with made-up names.
