-- =========================================================
-- MEDICONNECT  |  Migration 004  |  Appointment booking
--
-- Run AFTER 002 and 003. Safe to re-run. Transactional.
--
-- Adds:
--   get_booked_slots()   which times are already taken for a doctor/date
--   book_appointment()   validated booking (availability, past dates, mode)
--   my_appointments      the logged-in patient's appointments, with names
-- And tightens permissions:
--   direct INSERT on appointments is removed (must use book_appointment)
--   patients can only cancel pending/confirmed appointments
--
-- Slot length is 30 minutes. Times use India time (Asia/Kolkata).
-- day_of_week: 0 = Sunday ... 6 = Saturday.
-- =========================================================

begin;

-- ---------------------------------------------------------
-- 1. Booked slots for a doctor on a date
-- Patients cannot read other people's appointments, so this
-- function returns ONLY the start times (no patient details).
-- ---------------------------------------------------------

create or replace function public.get_booked_slots(
    p_doctor_id uuid,
    p_date      date
)
returns table (start_time time)
language sql
stable
security definer
set search_path = public
as $$
    select a.start_time
    from public.appointments a
    where a.doctor_id = p_doctor_id
      and a.appointment_date = p_date
      and a.status in ('pending', 'confirmed')
$$;

revoke all on function public.get_booked_slots(uuid, date) from public;
grant execute on function public.get_booked_slots(uuid, date) to authenticated;


-- ---------------------------------------------------------
-- 2. Book an appointment (all validation happens here)
-- ---------------------------------------------------------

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
    -- Must be a logged-in patient
    v_patient_id := public.current_patient_id();

    if v_patient_id is null then
        raise exception 'Please log in with a patient account to book.'
            using errcode = '28000';
    end if;

    -- Not in the past, and not too far ahead
    if p_date < v_now::date
       or (p_date = v_now::date and p_start_time <= v_now::time) then
        raise exception 'You cannot book a time that has already passed.'
            using errcode = 'P0001';
    end if;

    if p_date > v_now::date + 60 then
        raise exception 'Appointments can be booked up to 60 days ahead.'
            using errcode = 'P0001';
    end if;

    -- Slot must sit inside the doctor's availability, on a 30-minute boundary
    v_end_time := p_start_time + interval '30 minutes';

    if v_end_time <= p_start_time then
        raise exception 'Invalid time slot.' using errcode = 'P0001';
    end if;

    if not exists (
        select 1
        from public.doctor_availability da
        join public.hospitals h on h.id = da.hospital_id
        where da.doctor_id   = p_doctor_id
          and da.hospital_id = p_hospital_id
          and h.status       = 'approved'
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

    -- Online consultations only if the doctor offers them
    if p_mode = 'online' and not exists (
        select 1 from public.doctors
        where id = p_doctor_id and online_consultation_available
    ) then
        raise exception 'This doctor does not offer online consultations.'
            using errcode = 'P0001';
    end if;

    -- Simple daily token number for the doctor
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

revoke all on function public.book_appointment(uuid, uuid, date, time, public.appointment_mode, text) from public;
grant execute on function public.book_appointment(uuid, uuid, date, time, public.appointment_mode, text) to authenticated;


-- ---------------------------------------------------------
-- 3. Tighten appointments permissions
-- ---------------------------------------------------------

-- Booking now goes through book_appointment() only
revoke insert on public.appointments from authenticated;
drop policy if exists "Patients can book appointments" on public.appointments;

-- Patients can cancel only appointments that are still active
drop policy if exists "Patients can cancel own appointments" on public.appointments;
create policy "Patients can cancel own appointments"
    on public.appointments for update
    to authenticated
    using (
        patient_id = public.current_patient_id()
        and status in ('pending', 'confirmed')
    )
    with check (
        patient_id = public.current_patient_id()
        and status = 'cancelled'
    );


-- ---------------------------------------------------------
-- 4. View: the logged-in patient's appointments, with names
-- Filters on the caller's identity, so each patient only
-- ever sees their own rows.
-- ---------------------------------------------------------

create or replace view public.my_appointments as
select
    a.id,
    a.appointment_date,
    a.start_time,
    a.end_time,
    a.mode,
    a.status,
    a.reason,
    a.token_number,
    a.created_at,
    a.doctor_id,
    a.hospital_id,
    u.full_name     as doctor_name,
    s.name          as specialization,
    h.name          as hospital_name,
    h.address       as hospital_address,
    h.phone         as hospital_phone,
    h.latitude      as hospital_latitude,
    h.longitude     as hospital_longitude
from public.appointments a
join public.doctors d   on d.id = a.doctor_id
join public.users u     on u.id = d.user_id
join public.hospitals h on h.id = a.hospital_id
left join public.specializations s on s.id = d.specialization_id
where a.patient_id = public.current_patient_id();

revoke all on public.my_appointments from public;
grant select on public.my_appointments to authenticated;

commit;
