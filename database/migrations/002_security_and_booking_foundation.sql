-- =========================================================
-- MEDICONNECT  |  Migration 002
-- Security hardening + foundation for doctors & booking
--
-- Run in the Supabase SQL Editor. Safe to re-run.
-- Wrapped in a transaction: if anything fails, nothing is applied.
--
-- What this does:
--   1. Stops users from changing their own role/email (privilege escalation)
--   2. Makes signup create the patients row too, and backfills existing users
--   3. Adds RLS policies for patients, doctors, availability, appointments
--   4. Adds a safe public view for doctor listings (no emails/phones exposed)
--   5. Prevents double-booking and invalid time ranges
--   6. Adds updated_at triggers and a few indexes
-- =========================================================

begin;


-- ---------------------------------------------------------
-- 0. HELPER FUNCTIONS (used inside RLS policies)
-- SECURITY DEFINER avoids recursive RLS lookups on users.
-- ---------------------------------------------------------

create or replace function public.current_user_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
    select id from public.users where auth_id = auth.uid()
$$;

create or replace function public.current_patient_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
    select p.id
    from public.patients p
    join public.users u on u.id = p.user_id
    where u.auth_id = auth.uid()
$$;

revoke all on function public.current_user_id() from public;
revoke all on function public.current_patient_id() from public;
grant execute on function public.current_user_id() to authenticated;
grant execute on function public.current_patient_id() to authenticated;


-- ---------------------------------------------------------
-- 1. USERS: lock down which columns a user can edit
-- Existing policy only checks "is this my row", so without this
-- a user could run: update users set role = 'super_admin'.
-- Admins can still change roles from the SQL Editor / service role.
-- ---------------------------------------------------------

revoke insert, update, delete on public.users from anon, authenticated;

grant update (full_name, phone, profile_image)
    on public.users to authenticated;


-- ---------------------------------------------------------
-- 2. SIGNUP TRIGGER: also create the patients row
-- appointments.patient_id references patients(id), so every
-- new patient needs a patients row.
-- ---------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    new_user_id uuid;
begin
    insert into public.users (auth_id, full_name, email, phone, role)
    values (
        new.id,
        coalesce(new.raw_user_meta_data->>'full_name', 'User'),
        new.email,
        coalesce(new.raw_user_meta_data->>'phone', ''),
        'patient'
    )
    returning id into new_user_id;

    insert into public.patients (user_id)
    values (new_user_id);

    return new;
end;
$$;

-- Backfill: patients rows for users that already exist
insert into public.patients (user_id)
select u.id
from public.users u
where u.role = 'patient'
  and not exists (
      select 1 from public.patients p where p.user_id = u.id
  );


-- ---------------------------------------------------------
-- 3. RLS POLICIES
-- (RLS is already enabled on all tables.)
-- ---------------------------------------------------------

-- ---- patients: own record only
drop policy if exists "Patients can view own record" on public.patients;
create policy "Patients can view own record"
    on public.patients for select
    to authenticated
    using (user_id = public.current_user_id());

drop policy if exists "Patients can update own record" on public.patients;
create policy "Patients can update own record"
    on public.patients for update
    to authenticated
    using (user_id = public.current_user_id())
    with check (user_id = public.current_user_id());

revoke insert, delete on public.patients from anon, authenticated;
revoke update on public.patients from authenticated;
grant update (
    date_of_birth, gender, blood_group, address,
    emergency_contact_name, emergency_contact_phone
) on public.patients to authenticated;


-- ---- specializations: public read
drop policy if exists "Public can view specializations" on public.specializations;
create policy "Public can view specializations"
    on public.specializations for select
    to anon, authenticated
    using (true);


-- ---- doctors: public read (no personal contact data lives here)
drop policy if exists "Public can view doctors" on public.doctors;
create policy "Public can view doctors"
    on public.doctors for select
    to anon, authenticated
    using (true);


-- ---- doctor_hospitals: visible only for approved hospitals
drop policy if exists "Public can view doctor hospitals" on public.doctor_hospitals;
create policy "Public can view doctor hospitals"
    on public.doctor_hospitals for select
    to anon, authenticated
    using (
        exists (
            select 1 from public.hospitals h
            where h.id = doctor_hospitals.hospital_id
              and h.status = 'approved'
        )
    );


-- ---- doctor_availability: visible only for approved hospitals
drop policy if exists "Public can view doctor availability" on public.doctor_availability;
create policy "Public can view doctor availability"
    on public.doctor_availability for select
    to anon, authenticated
    using (
        exists (
            select 1 from public.hospitals h
            where h.id = doctor_availability.hospital_id
              and h.status = 'approved'
        )
    );


-- ---- hospital_admins: a user can see their own assignments
drop policy if exists "Users can view own hospital admin links" on public.hospital_admins;
create policy "Users can view own hospital admin links"
    on public.hospital_admins for select
    to authenticated
    using (user_id = public.current_user_id());


-- ---- appointments
-- Patients: see their own, create as 'pending' only, cancel only.
-- Doctors: see appointments assigned to them.
-- Hospital admins: see appointments of their hospitals.

drop policy if exists "Patients can view own appointments" on public.appointments;
create policy "Patients can view own appointments"
    on public.appointments for select
    to authenticated
    using (patient_id = public.current_patient_id());

drop policy if exists "Doctors can view their appointments" on public.appointments;
create policy "Doctors can view their appointments"
    on public.appointments for select
    to authenticated
    using (
        doctor_id in (
            select d.id from public.doctors d
            where d.user_id = public.current_user_id()
        )
    );

drop policy if exists "Hospital admins can view hospital appointments" on public.appointments;
create policy "Hospital admins can view hospital appointments"
    on public.appointments for select
    to authenticated
    using (
        hospital_id in (
            select ha.hospital_id from public.hospital_admins ha
            where ha.user_id = public.current_user_id()
        )
    );

drop policy if exists "Patients can book appointments" on public.appointments;
create policy "Patients can book appointments"
    on public.appointments for insert
    to authenticated
    with check (
        patient_id = public.current_patient_id()
        and exists (
            select 1 from public.doctor_hospitals dh
            where dh.doctor_id = appointments.doctor_id
              and dh.hospital_id = appointments.hospital_id
        )
    );

drop policy if exists "Patients can cancel own appointments" on public.appointments;
create policy "Patients can cancel own appointments"
    on public.appointments for update
    to authenticated
    using (patient_id = public.current_patient_id())
    with check (
        patient_id = public.current_patient_id()
        and status = 'cancelled'
    );

-- Column-level limits: patients cannot set status/meeting_link/token/notes on insert,
-- and can only touch `status` on update.
revoke insert, update, delete on public.appointments from anon, authenticated;

grant insert (
    patient_id, doctor_id, hospital_id,
    appointment_date, start_time, end_time, mode, reason
) on public.appointments to authenticated;

grant update (status) on public.appointments to authenticated;


-- ---------------------------------------------------------
-- 4. SAFE PUBLIC VIEW FOR DOCTOR LISTINGS
-- The users table is private (own row only), so doctor names
-- would be invisible to patients. This view exposes only
-- public-safe fields, for doctors at approved hospitals.
-- (Supabase's linter may flag it as a "security definer view";
--  that is intentional here, and it selects only safe columns.)
-- ---------------------------------------------------------

create or replace view public.hospital_doctors as
select
    d.id                        as doctor_id,
    dh.hospital_id,
    dh.department_id,
    dep.name                    as department_name,
    u.full_name,
    u.profile_image,
    s.name                      as specialization,
    d.qualification,
    d.experience_years,
    d.consultation_fee,
    d.bio,
    d.rating,
    d.online_consultation_available
from public.doctors d
join public.users u             on u.id = d.user_id
join public.doctor_hospitals dh on dh.doctor_id = d.id
join public.hospitals h         on h.id = dh.hospital_id
left join public.specializations s on s.id = d.specialization_id
left join public.departments dep   on dep.id = dh.department_id
where h.status = 'approved';

revoke all on public.hospital_doctors from public;
grant select on public.hospital_doctors to anon, authenticated;


-- ---------------------------------------------------------
-- 5. DATA INTEGRITY
-- ---------------------------------------------------------

-- No two active appointments for the same doctor, date and start time.
create unique index if not exists uq_appointments_active_slot
    on public.appointments (doctor_id, appointment_date, start_time)
    where status in ('pending', 'confirmed');

-- Time ranges must make sense
alter table public.appointments
    drop constraint if exists chk_appointments_time_range;
alter table public.appointments
    add constraint chk_appointments_time_range
    check (end_time is null or end_time > start_time);

alter table public.doctor_availability
    drop constraint if exists chk_availability_time_range;
alter table public.doctor_availability
    add constraint chk_availability_time_range
    check (end_time > start_time);

-- No duplicate availability rows
create unique index if not exists uq_doctor_availability_slot
    on public.doctor_availability (doctor_id, hospital_id, day_of_week, start_time);

-- Valid coordinates
alter table public.hospitals
    drop constraint if exists chk_hospitals_coordinates;
alter table public.hospitals
    add constraint chk_hospitals_coordinates
    check (
        (latitude is null or latitude between -90 and 90)
        and (longitude is null or longitude between -180 and 180)
    );


-- ---------------------------------------------------------
-- 6. updated_at TRIGGERS
-- ---------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists trg_users_updated_at on public.users;
create trigger trg_users_updated_at
    before update on public.users
    for each row execute function public.set_updated_at();

drop trigger if exists trg_patients_updated_at on public.patients;
create trigger trg_patients_updated_at
    before update on public.patients
    for each row execute function public.set_updated_at();

drop trigger if exists trg_hospitals_updated_at on public.hospitals;
create trigger trg_hospitals_updated_at
    before update on public.hospitals
    for each row execute function public.set_updated_at();

drop trigger if exists trg_doctors_updated_at on public.doctors;
create trigger trg_doctors_updated_at
    before update on public.doctors
    for each row execute function public.set_updated_at();

drop trigger if exists trg_appointments_updated_at on public.appointments;
create trigger trg_appointments_updated_at
    before update on public.appointments
    for each row execute function public.set_updated_at();


-- ---------------------------------------------------------
-- 7. INDEXES for the lookups the app will do most
-- ---------------------------------------------------------

create index if not exists idx_hospital_departments_hospital
    on public.hospital_departments (hospital_id);

create index if not exists idx_hospital_services_hospital
    on public.hospital_services (hospital_id);

create index if not exists idx_doctor_hospitals_hospital
    on public.doctor_hospitals (hospital_id);

create index if not exists idx_doctor_availability_doctor
    on public.doctor_availability (doctor_id);


commit;
