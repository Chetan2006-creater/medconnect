-- =========================================================
-- MEDICONNECT  |  Migration 008  |  Staff portal
--
-- Doctor / hospital logins with a USER ID and password.
--
-- Run AFTER 002 - 007. Safe to re-run. Transactional.
--
-- HOW LOGIN WORKS
--   Supabase signs people in with an email. Staff do not have
--   (or need) a real email, so each staff account gets a private,
--   random "internal email" that nobody ever sees or types.
--   The staff portal asks for a USER ID; the backend looks up the
--   internal email, signs in, and hands the session to the browser.
--
-- WHO CAN DO WHAT
--   * Only the backend (service role) creates staff accounts, so
--     nobody can register themselves as a doctor or hospital.
--   * A hospital admin can add / edit / deactivate doctors of THEIR
--     hospital only (the backend checks this on every request).
--
-- Adds:
--   staff_accounts           user id, internal email, flags
--   my_staff_account         view: the caller's own staff account
--   doctor_hospitals.is_active   deactivated doctors disappear for patients
--   functions (service role only):
--     staff_register_hospital_admin, staff_create_doctor,
--     staff_update_doctor, staff_attach_login_to_doctor,
--     staff_set_availability
--   updated: handle_new_user, current_doctor_id, hospital_doctors,
--            book_appointment, public doctor policies
-- =========================================================

begin;


-- ---------------------------------------------------------
-- 1. staff_accounts
-- ---------------------------------------------------------

create table if not exists public.staff_accounts (
    user_id                 uuid primary key references public.users(id) on delete cascade,
    username                varchar(30) not null unique
                            check (username ~ '^[a-z0-9][a-z0-9._-]{3,29}$'),
    internal_email          text not null unique,
    account_type            varchar(20) not null
                            check (account_type in ('doctor', 'hospital_admin')),
    hospital_id             uuid references public.hospitals(id),
    must_change_credentials boolean not null default true,
    is_active               boolean not null default true,
    created_by              uuid references public.users(id),
    last_login_at           timestamptz,
    created_at              timestamptz default now(),
    updated_at              timestamptz default now()
);

create index if not exists idx_staff_accounts_hospital
    on public.staff_accounts (hospital_id);

alter table public.staff_accounts enable row level security;

-- No policies on purpose: the browser can never read this table.
-- Only the backend (service role) reads and writes it.
revoke all on public.staff_accounts from anon, authenticated;

drop trigger if exists trg_staff_accounts_updated_at on public.staff_accounts;
create trigger trg_staff_accounts_updated_at
    before update on public.staff_accounts
    for each row execute function public.set_updated_at();

-- What the logged-in staff member may know about their own account
create or replace view public.my_staff_account as
select
    sa.username,
    sa.account_type,
    sa.hospital_id,
    h.name                    as hospital_name,
    sa.must_change_credentials,
    sa.is_active
from public.staff_accounts sa
join public.users u        on u.id = sa.user_id
left join public.hospitals h on h.id = sa.hospital_id
where u.auth_id = auth.uid();

revoke all on public.my_staff_account from public;
grant select on public.my_staff_account to authenticated;


-- ---------------------------------------------------------
-- 2. Signup trigger: staff accounts are created WITHOUT a patient profile
-- The marker lives in app_metadata, which only the backend can set.
-- (Anything a visitor sends while signing up ends up in
-- user_metadata, which is never trusted for roles.)
-- ---------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    new_user_id uuid;
    v_type      text := new.raw_app_meta_data ->> 'account_type';
begin
    if v_type in ('doctor', 'hospital_admin') then

        insert into public.users (auth_id, full_name, email, phone, role)
        values (
            new.id,
            coalesce(new.raw_user_meta_data ->> 'full_name', 'Staff'),
            new.email,
            nullif(new.raw_user_meta_data ->> 'phone', ''),
            v_type::public.user_role
        );

        return new;
    end if;

    insert into public.users (auth_id, full_name, email, phone, role)
    values (
        new.id,
        coalesce(new.raw_user_meta_data ->> 'full_name', 'User'),
        new.email,
        coalesce(new.raw_user_meta_data ->> 'phone', ''),
        'patient'
    )
    returning id into new_user_id;

    insert into public.patients (user_id)
    values (new_user_id);

    return new;
end;
$$;


-- ---------------------------------------------------------
-- 3. Deactivated staff lose access immediately
-- ---------------------------------------------------------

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
      and not exists (
          select 1 from public.staff_accounts sa
          where sa.user_id = u.id and not sa.is_active
      )
$$;


-- ---------------------------------------------------------
-- 4. Deactivating a doctor hides them from patients
-- ---------------------------------------------------------

alter table public.doctor_hospitals
    add column if not exists is_active boolean not null default true;

drop policy if exists "Public can view doctor hospitals" on public.doctor_hospitals;
create policy "Public can view doctor hospitals"
    on public.doctor_hospitals for select
    to anon, authenticated
    using (
        is_active
        and exists (
            select 1 from public.hospitals h
            where h.id = doctor_hospitals.hospital_id
              and h.status = 'approved'
        )
    );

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
        and exists (
            select 1 from public.doctor_hospitals dh
            where dh.doctor_id   = doctor_availability.doctor_id
              and dh.hospital_id = doctor_availability.hospital_id
              and dh.is_active
        )
    );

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
where h.status = 'approved'
  and dh.is_active;

-- Booking also refuses deactivated doctors
create or replace function public.book_appointment(
    p_doctor_id   uuid,
    p_hospital_id uuid,
    p_date        date,
    p_start_time  time,
    p_mode        public.appointment_mode,
    p_reason      text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
    v_patient_id uuid;
    v_end_time   time;
    v_now        timestamp := (now() at time zone 'Asia/Kolkata');
    v_token      text;
    v_row        public.appointments;
begin
    v_patient_id := public.current_patient_id();

    if v_patient_id is null then
        raise exception 'Please log in with a patient account to book.'
            using errcode = '28000';
    end if;

    if p_date < v_now::date
       or (p_date = v_now::date and p_start_time <= v_now::time) then
        raise exception 'You cannot book a time that has already passed.'
            using errcode = 'P0001';
    end if;

    if p_date > v_now::date + 60 then
        raise exception 'Appointments can be booked up to 60 days ahead.'
            using errcode = 'P0001';
    end if;

    v_end_time := p_start_time + interval '30 minutes';

    if v_end_time <= p_start_time then
        raise exception 'Invalid time slot.' using errcode = 'P0001';
    end if;

    if not exists (
        select 1
        from public.doctor_availability da
        join public.hospitals h         on h.id = da.hospital_id
        join public.doctor_hospitals dh on dh.doctor_id = da.doctor_id
                                       and dh.hospital_id = da.hospital_id
        where da.doctor_id   = p_doctor_id
          and da.hospital_id = p_hospital_id
          and h.status       = 'approved'
          and dh.is_active
          and da.day_of_week = extract(dow from p_date)::int
          and p_start_time  >= da.start_time
          and v_end_time    <= da.end_time
          and mod(
                extract(epoch from (p_start_time - da.start_time))::int,
                1800
              ) = 0
    ) then
        raise exception 'That time is not available for this doctor.'
            using errcode = 'P0001';
    end if;

    if p_mode = 'online' and not exists (
        select 1 from public.doctors
        where id = p_doctor_id and online_consultation_available
    ) then
        raise exception 'This doctor does not offer online consultations.'
            using errcode = 'P0001';
    end if;

    select lpad((count(*) + 1)::text, 3, '0')
    into v_token
    from public.appointments
    where doctor_id = p_doctor_id
      and appointment_date = p_date
      and status in ('pending', 'confirmed');

    insert into public.appointments (
        patient_id, doctor_id, hospital_id,
        appointment_date, start_time, end_time,
        mode, reason, token_number
    )
    values (
        v_patient_id, p_doctor_id, p_hospital_id,
        p_date, p_start_time, v_end_time,
        p_mode, nullif(trim(p_reason), ''), v_token
    )
    returning * into v_row;

    return v_row;

exception
    when unique_violation then
        raise exception 'That slot was just booked by someone else. Please choose another time.'
            using errcode = '23505';
end;
$$;


-- ---------------------------------------------------------
-- 5. BACKEND-ONLY FUNCTIONS
-- The backend verifies who is asking, then calls these with the
-- service role. They are not callable from the browser.
-- ---------------------------------------------------------

-- Weekly schedule from JSON: [{"day":1,"start":"09:00","end":"13:00"}, ...]
-- day: 0 = Sunday ... 6 = Saturday. Times must be on the half hour.
create or replace function public.staff_set_availability(
    p_doctor_id    uuid,
    p_hospital_id  uuid,
    p_availability jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    v_item  jsonb;
    v_day   int;
    v_start time;
    v_end   time;
begin
    if p_availability is null or jsonb_typeof(p_availability) <> 'array' then
        raise exception 'Availability must be a list.' using errcode = 'P0001';
    end if;

    if jsonb_array_length(p_availability) > 28 then
        raise exception 'Too many availability windows.' using errcode = 'P0001';
    end if;

    delete from public.doctor_availability
    where doctor_id = p_doctor_id and hospital_id = p_hospital_id;

    for v_item in select * from jsonb_array_elements(p_availability) loop

        v_day   := (v_item ->> 'day')::int;
        v_start := (v_item ->> 'start')::time;
        v_end   := (v_item ->> 'end')::time;

        if v_day not between 0 and 6 then
            raise exception 'Day must be between 0 and 6.' using errcode = 'P0001';
        end if;

        if v_end <= v_start then
            raise exception 'End time must be after start time.' using errcode = 'P0001';
        end if;

        if mod(extract(epoch from v_start)::int, 1800) <> 0
           or mod(extract(epoch from v_end)::int, 1800) <> 0 then
            raise exception 'Times must be on the hour or half hour.' using errcode = 'P0001';
        end if;

        insert into public.doctor_availability (
            doctor_id, hospital_id, day_of_week, start_time, end_time
        )
        values (p_doctor_id, p_hospital_id, v_day, v_start, v_end);

    end loop;
end;
$$;


-- A hospital's login (used by the seed script)
create or replace function public.staff_register_hospital_admin(
    p_auth_id        uuid,
    p_hospital_id    uuid,
    p_username       text,
    p_internal_email text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
    v_user_id uuid;
begin
    select id into v_user_id from public.users where auth_id = p_auth_id;

    if v_user_id is null then
        raise exception 'The login account was not created.' using errcode = 'P0001';
    end if;

    if not exists (select 1 from public.hospitals where id = p_hospital_id) then
        raise exception 'Hospital not found.' using errcode = 'P0002';
    end if;

    insert into public.hospital_admins (user_id, hospital_id)
    values (v_user_id, p_hospital_id)
    on conflict (user_id, hospital_id) do nothing;

    insert into public.staff_accounts (
        user_id, username, internal_email, account_type, hospital_id
    )
    values (v_user_id, p_username, p_internal_email, 'hospital_admin', p_hospital_id);

    return v_user_id;
end;
$$;


-- A new doctor, created by a hospital
create or replace function public.staff_create_doctor(
    p_auth_id           uuid,
    p_hospital_id       uuid,
    p_full_name         text,
    p_phone             text,
    p_specialization_id uuid,
    p_department_id     uuid,
    p_qualification     text,
    p_experience        integer,
    p_fee               numeric,
    p_bio               text,
    p_online            boolean,
    p_availability      jsonb,
    p_username          text,
    p_internal_email    text,
    p_created_by        uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
    v_user_id   uuid;
    v_doctor_id uuid;
begin
    select id into v_user_id from public.users where auth_id = p_auth_id;

    if v_user_id is null then
        raise exception 'The login account was not created.' using errcode = 'P0001';
    end if;

    if p_department_id is not null and not exists (
        select 1 from public.hospital_departments
        where hospital_id = p_hospital_id and department_id = p_department_id
    ) then
        raise exception 'That department does not belong to this hospital.'
            using errcode = 'P0001';
    end if;

    if p_experience not between 0 and 70 then
        raise exception 'Experience must be between 0 and 70 years.' using errcode = 'P0001';
    end if;

    if p_fee < 0 or p_fee > 100000 then
        raise exception 'Fee is out of range.' using errcode = 'P0001';
    end if;

    update public.users
    set full_name = trim(p_full_name),
        phone     = nullif(trim(coalesce(p_phone, '')), '')
    where id = v_user_id;

    insert into public.doctors (
        user_id, specialization_id, qualification, experience_years,
        consultation_fee, bio, online_consultation_available
    )
    values (
        v_user_id, p_specialization_id,
        nullif(trim(coalesce(p_qualification, '')), ''),
        p_experience, p_fee,
        nullif(trim(coalesce(p_bio, '')), ''),
        coalesce(p_online, false)
    )
    returning id into v_doctor_id;

    insert into public.doctor_hospitals (doctor_id, hospital_id, department_id)
    values (v_doctor_id, p_hospital_id, p_department_id);

    perform public.staff_set_availability(v_doctor_id, p_hospital_id, p_availability);

    insert into public.staff_accounts (
        user_id, username, internal_email, account_type, hospital_id, created_by
    )
    values (
        v_user_id, p_username, p_internal_email, 'doctor', p_hospital_id, p_created_by
    );

    return v_doctor_id;
end;
$$;


-- Edit a doctor of this hospital
create or replace function public.staff_update_doctor(
    p_hospital_id       uuid,
    p_doctor_id         uuid,
    p_full_name         text,
    p_phone             text,
    p_specialization_id uuid,
    p_department_id     uuid,
    p_qualification     text,
    p_experience        integer,
    p_fee               numeric,
    p_bio               text,
    p_online            boolean,
    p_availability      jsonb default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    v_user_id uuid;
begin
    select d.user_id into v_user_id
    from public.doctors d
    join public.doctor_hospitals dh on dh.doctor_id = d.id
    where d.id = p_doctor_id and dh.hospital_id = p_hospital_id;

    if v_user_id is null then
        raise exception 'Doctor not found at this hospital.' using errcode = 'P0002';
    end if;

    if p_department_id is not null and not exists (
        select 1 from public.hospital_departments
        where hospital_id = p_hospital_id and department_id = p_department_id
    ) then
        raise exception 'That department does not belong to this hospital.'
            using errcode = 'P0001';
    end if;

    if p_experience not between 0 and 70 then
        raise exception 'Experience must be between 0 and 70 years.' using errcode = 'P0001';
    end if;

    if p_fee < 0 or p_fee > 100000 then
        raise exception 'Fee is out of range.' using errcode = 'P0001';
    end if;

    update public.users
    set full_name = trim(p_full_name),
        phone     = nullif(trim(coalesce(p_phone, '')), '')
    where id = v_user_id;

    update public.doctors
    set specialization_id = p_specialization_id,
        qualification     = nullif(trim(coalesce(p_qualification, '')), ''),
        experience_years  = p_experience,
        consultation_fee  = p_fee,
        bio               = nullif(trim(coalesce(p_bio, '')), ''),
        online_consultation_available = coalesce(p_online, false)
    where id = p_doctor_id;

    update public.doctor_hospitals
    set department_id = p_department_id
    where doctor_id = p_doctor_id and hospital_id = p_hospital_id;

    if p_availability is not null then
        perform public.staff_set_availability(p_doctor_id, p_hospital_id, p_availability);
    end if;
end;
$$;


-- Give an EXISTING doctor (for example from the synthetic dataset)
-- a login, without losing their appointments or profile.
create or replace function public.staff_attach_login_to_doctor(
    p_doctor_id      uuid,
    p_hospital_id    uuid,
    p_auth_id        uuid,
    p_username       text,
    p_internal_email text,
    p_created_by     uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    v_doctor_user uuid;
    v_auto_user   uuid;
begin
    select d.user_id into v_doctor_user
    from public.doctors d
    join public.doctor_hospitals dh on dh.doctor_id = d.id
    where d.id = p_doctor_id and dh.hospital_id = p_hospital_id;

    if v_doctor_user is null then
        raise exception 'Doctor not found at this hospital.' using errcode = 'P0002';
    end if;

    if exists (select 1 from public.staff_accounts where user_id = v_doctor_user) then
        raise exception 'This doctor already has a login.' using errcode = 'P0001';
    end if;

    -- Remove the placeholder profile that the signup trigger just made
    select id into v_auto_user from public.users where auth_id = p_auth_id;

    if v_auto_user is not null and v_auto_user <> v_doctor_user then
        delete from public.users where id = v_auto_user;
    end if;

    update public.users
    set auth_id = p_auth_id,
        email   = p_internal_email,
        role    = 'doctor'
    where id = v_doctor_user;

    insert into public.staff_accounts (
        user_id, username, internal_email, account_type, hospital_id, created_by
    )
    values (
        v_doctor_user, p_username, p_internal_email, 'doctor', p_hospital_id, p_created_by
    );
end;
$$;


-- Only the backend may call these
revoke all on function public.staff_set_availability(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.staff_register_hospital_admin(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.staff_create_doctor(uuid, uuid, text, text, uuid, uuid, text, integer, numeric, text, boolean, jsonb, text, text, uuid) from public, anon, authenticated;
revoke all on function public.staff_update_doctor(uuid, uuid, text, text, uuid, uuid, text, integer, numeric, text, boolean, jsonb) from public, anon, authenticated;
revoke all on function public.staff_attach_login_to_doctor(uuid, uuid, uuid, text, text, uuid) from public, anon, authenticated;

grant execute on function public.staff_set_availability(uuid, uuid, jsonb) to service_role;
grant execute on function public.staff_register_hospital_admin(uuid, uuid, text, text) to service_role;
grant execute on function public.staff_create_doctor(uuid, uuid, text, text, uuid, uuid, text, integer, numeric, text, boolean, jsonb, text, text, uuid) to service_role;
grant execute on function public.staff_update_doctor(uuid, uuid, text, text, uuid, uuid, text, integer, numeric, text, boolean, jsonb) to service_role;
grant execute on function public.staff_attach_login_to_doctor(uuid, uuid, uuid, text, text, uuid) to service_role;

commit;
