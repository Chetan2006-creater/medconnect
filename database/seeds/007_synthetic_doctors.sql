-- =========================================================
-- MEDICONNECT  |  007  |  Synthetic doctor dataset
--
-- Builds realistic DEMO doctors for the hospitals you already have.
-- Nothing is hard-coded to hospital names: it reads each approved
-- hospital and the departments linked to it, then creates doctors
-- that fit those departments.
--
--   * 2 doctors per department (3 for General Medicine, 1 for
--     Radiology / Pathology / Physiotherapy)
--   * correct specialization, qualification, experience, fee, rating
--   * a mix of morning, afternoon and evening schedules
--   * emergency departments get 7-day shift timings
--   * names are generated from a fixed list, so the result is the
--     same every time (no randomness)
--   * emails look like synthetic.doctor.N@mediconnect.invalid, so
--     they can never be real people or real logins
--
-- Run AFTER 002, 003, 004 and 005, in the Supabase SQL Editor.
-- Run it ONCE. (If you change your hospitals or departments later,
-- use the cleanup block at the bottom first, then run it again.)
--
-- To log in as one of these doctors, use 006 Block A with
--   v_sample_doctor_email = 'synthetic.doctor.1@mediconnect.invalid'
-- and run the preview query at the very bottom to find the right one.
-- =========================================================

begin;


-- ---------------------------------------------------------
-- 1. Department keyword -> specialization profile
-- The first matching row wins (lowest sort_order), so
-- "Neurosurgery" becomes Neurology, not General Surgery.
-- ---------------------------------------------------------

create temp table _dept_map (
    sort_order       int,
    pattern          text,
    spec             text,
    qualification    text,
    fee_min          int,
    fee_max          int,
    exp_min          int,
    exp_max          int,
    doctors_per_dept int,
    online           boolean,
    bio_focus        text
) on commit drop;

insert into _dept_map values
 ( 1, 'emergency|critical|trauma',  'Emergency Medicine',      'MBBS, MD (Emergency Medicine)',            500,  800,  6, 18, 2, false, 'emergency and critical care'),
 ( 2, 'cardio|heart',               'Cardiology',              'MBBS, MD, DM (Cardiology)',                800, 1300, 10, 28, 2, true,  'heart and vascular conditions'),
 ( 3, 'neuro',                      'Neurology',               'MBBS, MD, DM (Neurology)',                 800, 1300, 10, 26, 2, true,  'disorders of the brain and nervous system'),
 ( 4, 'endocrin|diabet',            'Endocrinology',           'MBBS, MD, DM (Endocrinology)',             700, 1100,  8, 24, 2, true,  'diabetes, thyroid and hormone disorders'),
 ( 5, 'ortho|bone|joint',           'Orthopedics',             'MBBS, MS (Orthopaedics)',                  600, 1000,  8, 26, 2, true,  'bone, joint and sports injuries'),
 ( 6, 'pediat|paediat|child',       'Pediatrics',              'MBBS, MD (Pediatrics)',                    400,  700,  6, 24, 2, true,  'child health and development'),
 ( 7, 'gyn|obst|maternity|women',   'Obstetrics & Gynecology', 'MBBS, MS (Obstetrics & Gynaecology)',      500,  900,  8, 26, 2, true,  'pregnancy care and women''s health'),
 ( 8, 'derma|skin',                 'Dermatology',             'MBBS, MD (Dermatology)',                   500,  900,  5, 20, 2, true,  'skin, hair and nail conditions'),
 ( 9, 'ophthal|eye',                'Ophthalmology',           'MBBS, MS (Ophthalmology)',                 500,  900,  6, 26, 2, false, 'eye care and vision'),
 (10, '\yent\y|otolaryn|\year\y',   'ENT',                     'MBBS, MS (ENT)',                           500,  800,  6, 24, 2, true,  'ear, nose and throat conditions'),
 (11, 'urolog',                     'Urology',                 'MBBS, MS, MCh (Urology)',                  700, 1100,  8, 26, 2, true,  'kidney, bladder and urinary conditions'),
 (12, 'nephro',                     'Nephrology',              'MBBS, MD, DM (Nephrology)',                700, 1100,  8, 24, 2, true,  'kidney disease'),
 (13, 'gastro',                     'Gastroenterology',        'MBBS, MD, DM (Gastroenterology)',          700, 1100,  8, 24, 2, true,  'digestive and liver disorders'),
 (14, 'pulmo|chest|respir',         'Pulmonology',             'MBBS, MD (Pulmonary Medicine)',            600, 1000,  8, 24, 2, true,  'lung and breathing disorders'),
 (15, 'oncolog|cancer',             'Oncology',                'MBBS, MD, DM (Medical Oncology)',          900, 1400,  8, 24, 2, true,  'cancer care'),
 (16, 'psychi|mental',              'Psychiatry',              'MBBS, MD (Psychiatry)',                    600, 1000,  6, 24, 2, true,  'mental health care'),
 (17, 'radiolog|imaging|x-?ray',    'Radiology',               'MBBS, MD (Radiodiagnosis)',                600,  900,  6, 24, 1, false, 'diagnostic imaging'),
 (18, 'patholog|laborator',         'Pathology',               'MBBS, MD (Pathology)',                     300,  600,  6, 24, 1, false, 'laboratory diagnostics'),
 (19, 'dent',                       'Dentistry',               'BDS, MDS',                                 300,  700,  4, 22, 2, false, 'dental care'),
 (20, 'physio|rehab',               'Physiotherapy',           'BPT, MPT',                                 300,  600,  3, 20, 1, false, 'physical rehabilitation'),
 (21, 'surg',                       'General Surgery',         'MBBS, MS (General Surgery)',               600, 1000,  8, 28, 2, false, 'abdominal and general surgical procedures'),
 (22, 'general med|internal|physician', 'General Medicine',    'MBBS, MD (General Medicine)',              300,  600,  6, 28, 3, true,  'primary care and adult medicine'),
 (99, '.*',                         'General Medicine',        'MBBS, MD (General Medicine)',              300,  600,  6, 28, 2, true,  'primary care and adult medicine');


-- ---------------------------------------------------------
-- 2. Name lists (31 first names x 29 surnames = 899 unique names)
-- ---------------------------------------------------------

create temp table _names on commit drop as
select
    array[
        'Anil','Sunita','Ravi','Lakshmi','Venkat','Padma','Suresh','Kavitha',
        'Ramesh','Anitha','Srinivas','Madhavi','Krishna','Swapna','Prasad',
        'Sridevi','Naveen','Divya','Harish','Bhavani','Kiran','Meera','Rajesh',
        'Pooja','Sandeep','Rekha','Mahesh','Deepika','Vikram','Anjali','Arjun'
    ] as first_names,
    array[
        'Reddy','Rao','Naidu','Sharma','Kumar','Varma','Chowdary','Gowda',
        'Murthy','Raju','Babu','Nair','Iyer','Menon','Patel','Gupta','Singh',
        'Das','Shetty','Pillai','Chandra','Rajan','Krishnan','Subramanian',
        'Bhat','Kulkarni','Desai','Joshi','Mehta'
    ] as last_names;


-- ---------------------------------------------------------
-- 3. Weekly schedule patterns (all on a 30-minute grid, so
--    they work with the booking slots)
--   0  Mon-Fri 09:00-13:00          morning
--   1  Mon-Fri 14:00-18:00          afternoon
--   2  Mon/Wed/Fri 10:00-14:00 + Tue/Thu 16:00-19:00
--   3  Tue-Sat 10:00-16:00
--   4  Mon-Sat 09:00-12:00 + Mon/Thu 17:00-19:30
--  10  every day 08:00-14:00        emergency morning shift
--  11  every day 14:00-20:00        emergency evening shift
-- day_of_week: 0 = Sunday ... 6 = Saturday
-- ---------------------------------------------------------

create temp table _pattern (
    pat        int,
    dow        int,
    start_time time,
    end_time   time
) on commit drop;

insert into _pattern
select 0,  d, time '09:00', time '13:00' from generate_series(1, 5) d
union all
select 1,  d, time '14:00', time '18:00' from generate_series(1, 5) d
union all
select 2,  d, time '10:00', time '14:00' from unnest(array[1, 3, 5]) d
union all
select 2,  d, time '16:00', time '19:00' from unnest(array[2, 4]) d
union all
select 3,  d, time '10:00', time '16:00' from generate_series(2, 6) d
union all
select 4,  d, time '09:00', time '12:00' from generate_series(1, 6) d
union all
select 4,  d, time '17:00', time '19:30' from unnest(array[1, 4]) d
union all
select 10, d, time '08:00', time '14:00' from generate_series(0, 6) d
union all
select 11, d, time '14:00', time '20:00' from generate_series(0, 6) d;


-- ---------------------------------------------------------
-- 4. Plan: one row per doctor to create
-- Every value comes from the doctor's running number n, so the
-- same hospitals always give the same doctors.
-- ---------------------------------------------------------

create temp table _plan on commit drop as
with dept as (
    select
        h.id   as hospital_id,
        h.name as hospital_name,
        d.id   as department_id,
        coalesce(d.name, 'General Medicine') as department_name
    from public.hospitals h
    left join public.hospital_departments hd on hd.hospital_id = h.id
    left join public.departments d           on d.id = hd.department_id
    where h.status = 'approved'
),
matched as (
    select
        dp.hospital_id, dp.hospital_name, dp.department_id, dp.department_name,
        m.sort_order, m.spec, m.qualification,
        m.fee_min, m.fee_max, m.exp_min, m.exp_max,
        m.doctors_per_dept, m.online, m.bio_focus
    from dept dp
    join _dept_map m on dp.department_name ~* m.pattern
),
best as (
    select distinct on (hospital_id, department_name) *
    from matched
    order by hospital_id, department_name, sort_order
),
expanded as (
    select b.*, k
    from best b
    cross join lateral generate_series(1, b.doctors_per_dept) as k
),
numbered as (
    select
        e.*,
        row_number() over (order by e.hospital_name, e.department_name, e.k)::int as n
    from expanded e
)
select
    nb.n,
    nb.hospital_id,
    nb.hospital_name,
    nb.department_id,
    nb.department_name,
    nb.spec,
    nb.qualification,
    nb.bio_focus,
    nb.exp_min + (nb.n * 13) % (nb.exp_max - nb.exp_min + 1)                      as experience,
    nb.fee_min + ((nb.n * 17) % ((nb.fee_max - nb.fee_min) / 50 + 1)) * 50       as fee,
    round((3.8 + ((nb.n * 7) % 12) / 10.0)::numeric, 1)                          as rating,
    (nb.online and nb.n % 4 <> 0)                                                 as online,
    case when nb.spec = 'Emergency Medicine' then 10 + nb.n % 2 else nb.n % 5 end as pattern,
    'Dr. '
        || nm.first_names[1 + (nb.n * 7)  % array_length(nm.first_names, 1)]
        || ' '
        || nm.last_names[1 + (nb.n * 11) % array_length(nm.last_names, 1)]       as full_name,
    'synthetic.doctor.' || nb.n || '@mediconnect.invalid'                         as email
from numbered nb
cross join _names nm;

alter table _plan add column bio text;

update _plan
set bio = full_name || ' is a ' || spec || ' specialist at ' || hospital_name
       || ' with ' || experience || ' years of experience in ' || bio_focus
       || '. Demo profile created from synthetic data.';


-- ---------------------------------------------------------
-- 5. Write the data (every insert skips rows that already exist)
-- ---------------------------------------------------------

insert into public.specializations (name, description)
select spec, 'Care for ' || min(bio_focus)
from _plan
group by spec
on conflict (name) do nothing;

insert into public.users (full_name, email, role)
select full_name, email, 'doctor'
from _plan
on conflict (email) do nothing;

insert into public.doctors (
    user_id, specialization_id, qualification, experience_years,
    consultation_fee, bio, rating, online_consultation_available
)
select u.id, s.id, p.qualification, p.experience,
       p.fee, p.bio, p.rating, p.online
from _plan p
join public.users u           on u.email = p.email
join public.specializations s on s.name  = p.spec
on conflict (user_id) do nothing;

insert into public.doctor_hospitals (doctor_id, hospital_id, department_id)
select d.id, p.hospital_id, p.department_id
from _plan p
join public.users u   on u.email = p.email
join public.doctors d on d.user_id = u.id
on conflict (doctor_id, hospital_id) do nothing;

insert into public.doctor_availability (
    doctor_id, hospital_id, day_of_week, start_time, end_time
)
select d.id, p.hospital_id, pt.dow, pt.start_time, pt.end_time
from _plan p
join public.users u   on u.email = p.email
join public.doctors d on d.user_id = u.id
join _pattern pt      on pt.pat = p.pattern
on conflict do nothing;

commit;


-- ---------------------------------------------------------
-- PREVIEW: what was created, per hospital and specialization
-- ---------------------------------------------------------

select
    h.name       as hospital,
    s.name       as specialization,
    count(*)     as doctors,
    min(u.email) as first_doctor_email
from public.doctor_hospitals dh
join public.hospitals h            on h.id = dh.hospital_id
join public.doctors d              on d.id = dh.doctor_id
join public.users u                on u.id = d.user_id
left join public.specializations s on s.id = d.specialization_id
where u.email like 'synthetic.doctor.%@mediconnect.invalid'
group by h.name, s.name
order by h.name, s.name;


-- ---------------------------------------------------------
-- OPTIONAL CLEANUP (destructive; keep these lines commented)
--
-- 1) Remove the earlier 6 "(Sample)" doctors from 003. Only do this if
--    you did NOT link a login to one of them and nobody booked them.
--
-- 2) Remove this synthetic dataset before regenerating it. This also
--    deletes any appointments and notes made with these doctors.
--
-- begin;
--
-- -- change the LIKE pattern below to one of these:
-- --   '%.doctor%@mediconnect.invalid'      both datasets
-- --   'synthetic.doctor.%@mediconnect.invalid'   synthetic only
-- --   'sample.doctor%@mediconnect.invalid'       003 samples only
--
-- with doomed as (
--     select d.id as doctor_id, u.id as user_id
--     from public.doctors d
--     join public.users u on u.id = d.user_id
--     where u.email like 'synthetic.doctor.%@mediconnect.invalid'
-- )
-- , _c  as (delete from public.consultations     where doctor_id in (select doctor_id from doomed))
-- , _a  as (delete from public.appointments      where doctor_id in (select doctor_id from doomed))
-- , _av as (delete from public.doctor_availability where doctor_id in (select doctor_id from doomed))
-- , _dh as (delete from public.doctor_hospitals  where doctor_id in (select doctor_id from doomed))
-- , _d  as (delete from public.doctors           where id        in (select doctor_id from doomed))
-- delete from public.users where id in (select user_id from doomed);
--
-- commit;
