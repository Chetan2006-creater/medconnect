-- =========================================================
-- MEDICONNECT  |  Migration 005
-- Medical records for patients + dashboards for doctors and
-- hospital admins.
--
-- Run AFTER 002, 003 and 004. Safe to re-run. Transactional.
--
-- PRIVACY MODEL (important)
--   * A patient always sees only their own data.
--   * A doctor can see a patient's profile and SHARED records only
--     if that patient has a non-cancelled appointment with them.
--   * A hospital admin can see the same, only for patients who have
--     a non-cancelled appointment at their hospital.
--   * Patients can mark any record as private (shared = false), and
--     then no doctor or admin can see it.
--   * Doctors and admins change appointments only through
--     update_appointment_status() / save_consultation().
--
-- Adds:
--   patients.allergies, patients.chronic_conditions
--   medical_records     uploaded reports (files live in Storage)
--   consultations       doctor notes and prescriptions
--   storage bucket      medical-reports (private, 10 MB, PDF/JPG/PNG/WebP)
--   views               staff_appointments, staff_patient_profiles,
--                       staff_consultations, my_consultations
--   functions           update_appointment_status, save_consultation
-- =========================================================

begin;


-- ---------------------------------------------------------
-- 1. Health profile fields the patient can edit
-- ---------------------------------------------------------

alter table public.patients add column if not exists allergies text;
alter table public.patients add column if not exists chronic_conditions text;

grant update (allergies, chronic_conditions) on public.patients to authenticated;


-- ---------------------------------------------------------
-- 2. Helper functions (SECURITY DEFINER, used by policies/views)
-- ---------------------------------------------------------

-- The doctors.id of the logged-in user (null if not a doctor)
create or replace function public.current_doctor_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
    select d.id
    from public.doctors d
    join public.users u on u.id = d.user_id
    where u.auth_id = auth.uid()
$$;

-- The hospitals the logged-in user administers
create or replace function public.current_admin_hospital_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
    select ha.hospital_id
    from public.hospital_admins ha
    join public.users u on u.id = ha.user_id
    where u.auth_id = auth.uid()
$$;

-- Can the logged-in doctor / hospital admin access this patient?
-- Yes only if the patient has a non-cancelled appointment with
-- that doctor or at that hospital.
create or replace function public.staff_can_access_patient(p_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select exists (
        select 1
        from public.appointments a
        where a.patient_id = p_patient_id
          and a.status in ('pending', 'confirmed', 'completed', 'no_show')
          and (
                a.doctor_id = public.current_doctor_id()
                or a.hospital_id in (select public.current_admin_hospital_ids())
              )
    )
$$;

revoke all on function public.current_doctor_id() from public;
revoke all on function public.current_admin_hospital_ids() from public;
revoke all on function public.staff_can_access_patient(uuid) from public;
grant execute on function public.current_doctor_id() to authenticated;
grant execute on function public.current_admin_hospital_ids() to authenticated;
grant execute on function public.staff_can_access_patient(uuid) to authenticated;


-- ---------------------------------------------------------
-- 3. MEDICAL RECORDS (metadata; the file itself is in Storage)
-- ---------------------------------------------------------

create table if not exists public.medical_records (
    id             uuid primary key default gen_random_uuid(),
    patient_id     uuid not null references public.patients(id) on delete cascade,
    title          varchar(150) not null,
    record_type    varchar(30) not null default 'other'
                   check (record_type in (
                       'lab_report', 'prescription', 'imaging',
                       'discharge_summary', 'vaccination', 'other'
                   )),
    record_date    date,
    description    text,
    file_path      text not null unique,
    file_name      text,
    file_type      text,
    file_size      integer,
    appointment_id uuid references public.appointments(id) on delete set null,
    shared         boolean not null default true,
    created_at     timestamptz default now(),
    updated_at     timestamptz default now()
);

create index if not exists idx_medical_records_patient
    on public.medical_records (patient_id, created_at desc);

alter table public.medical_records enable row level security;

drop policy if exists "Patients view own records" on public.medical_records;
create policy "Patients view own records"
    on public.medical_records for select
    to authenticated
    using (patient_id = public.current_patient_id());

drop policy if exists "Staff view shared records of their patients" on public.medical_records;
create policy "Staff view shared records of their patients"
    on public.medical_records for select
    to authenticated
    using (shared and public.staff_can_access_patient(patient_id));

drop policy if exists "Patients add own records" on public.medical_records;
create policy "Patients add own records"
    on public.medical_records for insert
    to authenticated
    with check (
        patient_id = public.current_patient_id()
        and file_path like (auth.uid()::text || '/%')
        and (
            appointment_id is null
            or exists (
                select 1 from public.appointments a
                where a.id = appointment_id
                  and a.patient_id = public.current_patient_id()
            )
        )
    );

drop policy if exists "Patients update own records" on public.medical_records;
create policy "Patients update own records"
    on public.medical_records for update
    to authenticated
    using (patient_id = public.current_patient_id())
    with check (patient_id = public.current_patient_id());

drop policy if exists "Patients delete own records" on public.medical_records;
create policy "Patients delete own records"
    on public.medical_records for delete
    to authenticated
    using (patient_id = public.current_patient_id());

revoke all on public.medical_records from anon, authenticated;
grant select on public.medical_records to authenticated;
grant insert (
    patient_id, title, record_type, record_date, description,
    file_path, file_name, file_type, file_size, appointment_id, shared
) on public.medical_records to authenticated;
grant update (title, record_type, record_date, description, shared)
    on public.medical_records to authenticated;
grant delete on public.medical_records to authenticated;

drop trigger if exists trg_medical_records_updated_at on public.medical_records;
create trigger trg_medical_records_updated_at
    before update on public.medical_records
    for each row execute function public.set_updated_at();


-- ---------------------------------------------------------
-- 4. STORAGE: private bucket for report files
-- Files are stored as  <auth user id>/<file name>
-- ---------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'medical-reports',
    'medical-reports',
    false,
    10485760,
    array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
    set public = false,
        file_size_limit = 10485760,
        allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Patients upload own medical files" on storage.objects;
create policy "Patients upload own medical files"
    on storage.objects for insert
    to authenticated
    with check (
        bucket_id = 'medical-reports'
        and (storage.foldername(name))[1] = auth.uid()::text
    );

drop policy if exists "Patients read own medical files" on storage.objects;
create policy "Patients read own medical files"
    on storage.objects for select
    to authenticated
    using (
        bucket_id = 'medical-reports'
        and (storage.foldername(name))[1] = auth.uid()::text
    );

drop policy if exists "Patients delete own medical files" on storage.objects;
create policy "Patients delete own medical files"
    on storage.objects for delete
    to authenticated
    using (
        bucket_id = 'medical-reports'
        and (storage.foldername(name))[1] = auth.uid()::text
    );

-- Doctors/admins may open a file only if its record is shared
-- and the patient has an active appointment with them.
drop policy if exists "Staff read shared medical files" on storage.objects;
create policy "Staff read shared medical files"
    on storage.objects for select
    to authenticated
    using (
        bucket_id = 'medical-reports'
        and exists (
            select 1
            from public.medical_records r
            where r.file_path = storage.objects.name
              and r.shared
              and public.staff_can_access_patient(r.patient_id)
        )
    );


-- ---------------------------------------------------------
-- 5. CONSULTATIONS (doctor notes and prescriptions)
-- ---------------------------------------------------------

create table if not exists public.consultations (
    id              uuid primary key default gen_random_uuid(),
    appointment_id  uuid not null unique references public.appointments(id) on delete cascade,
    patient_id      uuid not null references public.patients(id) on delete cascade,
    doctor_id       uuid not null references public.doctors(id),
    hospital_id     uuid not null references public.hospitals(id),
    diagnosis       text,
    notes           text,
    prescription    text,
    follow_up_date  date,
    created_at      timestamptz default now(),
    updated_at      timestamptz default now()
);

create index if not exists idx_consultations_patient
    on public.consultations (patient_id, created_at desc);

alter table public.consultations enable row level security;

drop policy if exists "Patients view own consultations" on public.consultations;
create policy "Patients view own consultations"
    on public.consultations for select
    to authenticated
    using (patient_id = public.current_patient_id());

drop policy if exists "Doctors view own consultations" on public.consultations;
create policy "Doctors view own consultations"
    on public.consultations for select
    to authenticated
    using (doctor_id = public.current_doctor_id());

drop policy if exists "Admins view hospital consultations" on public.consultations;
create policy "Admins view hospital consultations"
    on public.consultations for select
    to authenticated
    using (hospital_id in (select public.current_admin_hospital_ids()));

-- Writes happen only through save_consultation()
revoke all on public.consultations from anon, authenticated;
grant select on public.consultations to authenticated;

drop trigger if exists trg_consultations_updated_at on public.consultations;
create trigger trg_consultations_updated_at
    before update on public.consultations
    for each row execute function public.set_updated_at();


-- ---------------------------------------------------------
-- 6. VIEWS
-- Each view filters on the caller's identity, so every person
-- only ever sees their own rows.
-- ---------------------------------------------------------

-- Appointments a doctor (their own) or hospital admin (their hospital) can manage
create or replace view public.staff_appointments as
select
    a.id,
    a.appointment_date,
    a.start_time,
    a.end_time,
    a.mode,
    a.status,
    a.reason,
    a.token_number,
    a.meeting_link,
    a.created_at,
    a.patient_id,
    pu.full_name        as patient_name,
    pu.phone            as patient_phone,
    pu.email            as patient_email,
    p.gender            as patient_gender,
    p.date_of_birth     as patient_dob,
    p.blood_group       as patient_blood_group,
    a.doctor_id,
    du.full_name        as doctor_name,
    s.name              as specialization,
    a.hospital_id,
    h.name              as hospital_name
from public.appointments a
join public.patients p   on p.id = a.patient_id
join public.users pu     on pu.id = p.user_id
join public.doctors d    on d.id = a.doctor_id
join public.users du     on du.id = d.user_id
join public.hospitals h  on h.id = a.hospital_id
left join public.specializations s on s.id = d.specialization_id
where a.doctor_id = public.current_doctor_id()
   or a.hospital_id in (select public.current_admin_hospital_ids());

-- Patient profile, only for patients the caller may access
create or replace view public.staff_patient_profiles as
select
    p.id                 as patient_id,
    u.full_name,
    u.email,
    u.phone,
    u.profile_image,
    p.date_of_birth,
    p.gender,
    p.blood_group,
    p.address,
    p.emergency_contact_name,
    p.emergency_contact_phone,
    p.allergies,
    p.chronic_conditions
from public.patients p
join public.users u on u.id = p.user_id
where public.staff_can_access_patient(p.id);

-- Consultation notes written by the caller (doctor) or at their hospital (admin)
create or replace view public.staff_consultations as
select
    c.id,
    c.appointment_id,
    c.patient_id,
    c.diagnosis,
    c.notes,
    c.prescription,
    c.follow_up_date,
    c.created_at,
    a.appointment_date,
    a.start_time,
    du.full_name   as doctor_name,
    s.name         as specialization,
    h.name         as hospital_name
from public.consultations c
join public.appointments a on a.id = c.appointment_id
join public.doctors d      on d.id = c.doctor_id
join public.users du       on du.id = d.user_id
join public.hospitals h    on h.id = c.hospital_id
left join public.specializations s on s.id = d.specialization_id
where c.doctor_id = public.current_doctor_id()
   or c.hospital_id in (select public.current_admin_hospital_ids());

-- A patient's own consultation notes and prescriptions
create or replace view public.my_consultations as
select
    c.id,
    c.appointment_id,
    c.diagnosis,
    c.notes,
    c.prescription,
    c.follow_up_date,
    c.created_at,
    a.appointment_date,
    a.start_time,
    du.full_name   as doctor_name,
    s.name         as specialization,
    h.name         as hospital_name
from public.consultations c
join public.appointments a on a.id = c.appointment_id
join public.doctors d      on d.id = c.doctor_id
join public.users du       on du.id = d.user_id
join public.hospitals h    on h.id = c.hospital_id
left join public.specializations s on s.id = d.specialization_id
where c.patient_id = public.current_patient_id();

revoke all on public.staff_appointments from public;
revoke all on public.staff_patient_profiles from public;
revoke all on public.staff_consultations from public;
revoke all on public.my_consultations from public;
grant select on public.staff_appointments to authenticated;
grant select on public.staff_patient_profiles to authenticated;
grant select on public.staff_consultations to authenticated;
grant select on public.my_consultations to authenticated;


-- ---------------------------------------------------------
-- 7. update_appointment_status()
-- Used by the assigned doctor and by admins of the hospital.
--   pending   -> confirmed | cancelled
--   confirmed -> completed | no_show | cancelled
-- ---------------------------------------------------------

create or replace function public.update_appointment_status(
    p_appointment_id uuid,
    p_status         public.appointment_status,
    p_meeting_link   text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
    v_row   public.appointments;
    v_today date := (now() at time zone 'Asia/Kolkata')::date;
    v_link  text := nullif(trim(coalesce(p_meeting_link, '')), '');
begin
    select * into v_row
    from public.appointments
    where id = p_appointment_id
    for update;

    if not found then
        raise exception 'Appointment not found.' using errcode = 'P0002';
    end if;

    if not (
        v_row.doctor_id is not distinct from public.current_doctor_id()
        or v_row.hospital_id in (select public.current_admin_hospital_ids())
    ) then
        raise exception 'You do not have access to this appointment.'
            using errcode = '42501';
    end if;

    if not (
        (v_row.status = 'pending'   and p_status in ('confirmed', 'cancelled'))
        or
        (v_row.status = 'confirmed' and p_status in ('completed', 'no_show', 'cancelled'))
    ) then
        raise exception 'Cannot change an appointment from % to %.',
            v_row.status, p_status
            using errcode = 'P0001';
    end if;

    if p_status in ('completed', 'no_show') and v_row.appointment_date > v_today then
        raise exception 'This can only be set on or after the appointment date.'
            using errcode = 'P0001';
    end if;

    if v_link is not null and (v_link !~* '^https://' or length(v_link) > 500) then
        raise exception 'The meeting link must start with https:// and be under 500 characters.'
            using errcode = 'P0001';
    end if;

    update public.appointments
    set status = p_status,
        meeting_link = case
            when p_status = 'confirmed' and v_row.mode = 'online' and v_link is not null
                then v_link
            else meeting_link
        end
    where id = p_appointment_id
    returning * into v_row;

    return v_row;
end;
$$;

revoke all on function public.update_appointment_status(uuid, public.appointment_status, text) from public;
grant execute on function public.update_appointment_status(uuid, public.appointment_status, text) to authenticated;


-- ---------------------------------------------------------
-- 8. save_consultation()
-- Only the assigned doctor, on or after the appointment date.
-- Creates or updates the notes; optionally marks it completed.
-- ---------------------------------------------------------

create or replace function public.save_consultation(
    p_appointment_id  uuid,
    p_diagnosis       text,
    p_notes           text,
    p_prescription    text,
    p_follow_up_date  date default null,
    p_mark_completed  boolean default true
)
returns public.consultations
language plpgsql
security definer
set search_path = public
as $$
declare
    v_appt  public.appointments;
    v_today date := (now() at time zone 'Asia/Kolkata')::date;
    v_row   public.consultations;
begin
    select * into v_appt
    from public.appointments
    where id = p_appointment_id
    for update;

    if not found then
        raise exception 'Appointment not found.' using errcode = 'P0002';
    end if;

    if v_appt.doctor_id is distinct from public.current_doctor_id() then
        raise exception 'Only the assigned doctor can write consultation notes.'
            using errcode = '42501';
    end if;

    if v_appt.status in ('cancelled', 'no_show') then
        raise exception 'Notes cannot be added to a cancelled or missed appointment.'
            using errcode = 'P0001';
    end if;

    if v_appt.appointment_date > v_today then
        raise exception 'Notes can be added on or after the appointment date.'
            using errcode = 'P0001';
    end if;

    if length(coalesce(p_diagnosis, ''))    > 3000
       or length(coalesce(p_notes, ''))        > 5000
       or length(coalesce(p_prescription, '')) > 5000 then
        raise exception 'One of the fields is too long.' using errcode = 'P0001';
    end if;

    insert into public.consultations (
        appointment_id, patient_id, doctor_id, hospital_id,
        diagnosis, notes, prescription, follow_up_date
    )
    values (
        p_appointment_id, v_appt.patient_id, v_appt.doctor_id, v_appt.hospital_id,
        nullif(trim(coalesce(p_diagnosis, '')), ''),
        nullif(trim(coalesce(p_notes, '')), ''),
        nullif(trim(coalesce(p_prescription, '')), ''),
        p_follow_up_date
    )
    on conflict (appointment_id) do update
        set diagnosis      = excluded.diagnosis,
            notes          = excluded.notes,
            prescription   = excluded.prescription,
            follow_up_date = excluded.follow_up_date
    returning * into v_row;

    if p_mark_completed and v_appt.status in ('pending', 'confirmed') then
        update public.appointments
        set status = 'completed'
        where id = p_appointment_id;
    end if;

    return v_row;
end;
$$;

revoke all on function public.save_consultation(uuid, text, text, text, date, boolean) from public;
grant execute on function public.save_consultation(uuid, text, text, text, date, boolean) to authenticated;

commit;
