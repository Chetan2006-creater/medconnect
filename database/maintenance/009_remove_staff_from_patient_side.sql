-- =========================================================
-- MEDICONNECT  |  009  |  Keep doctors and hospitals off the patient side
--
-- Doctors and hospitals use the staff portal only. This script:
--   STEP 1  shows what would be removed (changes nothing)
--   STEP 2  removes it
--   STEP 3  stops it from happening again
--
-- HOW TO RUN
--   1. Run STEP 1 on its own (select only that part, then Run).
--      Read the results. If they look right, continue.
--   2. Run STEP 2. It is one transaction: all or nothing.
--   3. Run STEP 3.
--
-- NOT touched:
--   * real patients
--   * accounts created by the staff portal (they have a row in
--     staff_accounts), including every hospital login you created
--     with the seed script and every doctor a hospital added
--   * doctor profiles (name, fee, schedule, appointments)
-- =========================================================


-- =========================================================
-- STEP 1: PREVIEW (changes nothing)
-- =========================================================

-- A. Doctor / hospital accounts that also have a PATIENT profile.
--    STEP 2 deletes these patient profiles, and also their bookings
--    and reports made as a patient.
select
    u.email,
    u.role,
    u.full_name,
    (select count(*) from public.appointments a    where a.patient_id = p.id) as bookings_as_patient,
    (select count(*) from public.medical_records r where r.patient_id = p.id) as uploaded_reports
from public.users u
join public.patients p on p.user_id = u.id
where u.role in ('doctor', 'hospital_admin')
order by u.role, u.email;

-- B. OLD-STYLE staff logins: doctor / hospital accounts that log in with a
--    real email (made by the earlier 006 script) and have no portal account.
--    STEP 2 removes their login. Hospital admin rows are deleted; doctor
--    profiles are kept and can be given a portal login from the hospital page.
select
    u.email,
    u.role,
    u.full_name
from public.users u
left join public.staff_accounts sa on sa.user_id = u.id
where u.role in ('doctor', 'hospital_admin')
  and sa.user_id is null
  and u.auth_id is not null
order by u.role, u.email;


-- =========================================================
-- STEP 2: CLEAN UP (run only after reading STEP 1)
-- =========================================================

begin;

-- 2a. Patient profiles that belong to doctor / hospital accounts
create temp table _staff_patients on commit drop as
select p.id
from public.patients p
join public.users u on u.id = p.user_id
where u.role in ('doctor', 'hospital_admin');

delete from public.medical_records where patient_id in (select id from _staff_patients);
delete from public.consultations   where patient_id in (select id from _staff_patients);
delete from public.appointments    where patient_id in (select id from _staff_patients);
delete from public.patients        where id         in (select id from _staff_patients);

-- 2b. Old-style staff logins (real email, no portal account)
create temp table _old_staff on commit drop as
select u.id as user_id, u.auth_id, u.role
from public.users u
left join public.staff_accounts sa on sa.user_id = u.id
where u.role in ('doctor', 'hospital_admin')
  and sa.user_id is null
  and u.auth_id is not null;

-- Hospital admin test accounts: remove completely
delete from public.hospital_admins
where user_id in (select user_id from _old_staff where role = 'hospital_admin');

delete from public.users
where id in (select user_id from _old_staff where role = 'hospital_admin');

-- Doctors: keep the profile, drop the login and the real email
update public.users
set auth_id = null,
    email   = 'former.doctor.' || id || '@mediconnect.invalid'
where id in (select user_id from _old_staff where role = 'doctor');

-- Finally remove the sign-in itself, so these emails can no longer log in
delete from auth.users
where id in (select auth_id from _old_staff);

commit;


-- =========================================================
-- STEP 3: GUARD (a doctor / hospital account can never get a
-- patient profile again)
-- =========================================================

create or replace function public.prevent_staff_patient_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    if exists (
        select 1
        from public.users u
        where u.id = new.user_id
          and u.role in ('doctor', 'hospital_admin')
    ) then
        raise exception 'Doctor and hospital accounts cannot have a patient profile.'
            using errcode = 'P0001';
    end if;

    return new;
end;
$$;

drop trigger if exists trg_no_staff_patient_profile on public.patients;
create trigger trg_no_staff_patient_profile
    before insert on public.patients
    for each row execute function public.prevent_staff_patient_profile();


-- =========================================================
-- CHECK (should return 0 rows)
-- =========================================================

select u.email, u.role
from public.users u
join public.patients p on p.user_id = u.id
where u.role in ('doctor', 'hospital_admin');
