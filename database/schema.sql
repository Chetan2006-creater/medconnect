-- =========================================================
-- MEDICONNECT
-- INITIAL DATABASE SCHEMA
-- =========================================================

-- Enable UUID generation
create extension if not exists "pgcrypto";


-- =========================================================
-- ENUM TYPES
-- =========================================================

create type user_role as enum (
    'patient',
    'doctor',
    'hospital_admin',
    'super_admin'
);

create type appointment_mode as enum (
    'online',
    'offline'
);

create type appointment_status as enum (
    'pending',
    'confirmed',
    'completed',
    'cancelled',
    'no_show'
);

create type hospital_status as enum (
    'pending',
    'approved',
    'suspended'
);


-- =========================================================
-- USERS
-- =========================================================

create table users (
    id uuid primary key default gen_random_uuid(),

    auth_id uuid unique,

    full_name varchar(150) not null,

    email varchar(255) unique not null,

    phone varchar(20),

    role user_role not null default 'patient',

    profile_image text,

    created_at timestamptz default now(),

    updated_at timestamptz default now()
);


-- =========================================================
-- PATIENTS
-- =========================================================

create table patients (
    id uuid primary key default gen_random_uuid(),

    user_id uuid not null unique
        references users(id) on delete cascade,

    date_of_birth date,

    gender varchar(30),

    blood_group varchar(10),

    address text,

    emergency_contact_name varchar(150),

    emergency_contact_phone varchar(20),

    created_at timestamptz default now(),

    updated_at timestamptz default now()
);


-- =========================================================
-- HOSPITALS
-- =========================================================

create table hospitals (
    id uuid primary key default gen_random_uuid(),

    name varchar(200) not null,

    description text,

    phone varchar(20),

    email varchar(255),

    address text not null,

    city varchar(100),

    state varchar(100),

    pincode varchar(20),

    latitude decimal(10,7),

    longitude decimal(10,7),

    rating decimal(2,1) default 0,

    emergency_available boolean default false,

    icu_available boolean default false,

    ambulance_available boolean default false,

    pharmacy_available boolean default false,

    laboratory_available boolean default false,

    status hospital_status default 'pending',

    created_at timestamptz default now(),

    updated_at timestamptz default now()
);


-- =========================================================
-- HOSPITAL ADMINS
-- =========================================================

create table hospital_admins (
    id uuid primary key default gen_random_uuid(),

    user_id uuid not null
        references users(id) on delete cascade,

    hospital_id uuid not null
        references hospitals(id) on delete cascade,

    created_at timestamptz default now(),

    unique(user_id, hospital_id)
);


-- =========================================================
-- DEPARTMENTS
-- =========================================================

create table departments (
    id uuid primary key default gen_random_uuid(),

    name varchar(150) not null,

    description text,

    created_at timestamptz default now()
);


-- =========================================================
-- HOSPITAL DEPARTMENTS
-- =========================================================

create table hospital_departments (
    id uuid primary key default gen_random_uuid(),

    hospital_id uuid not null
        references hospitals(id) on delete cascade,

    department_id uuid not null
        references departments(id) on delete cascade,

    created_at timestamptz default now(),

    unique(hospital_id, department_id)
);


-- =========================================================
-- SPECIALIZATIONS
-- =========================================================

create table specializations (
    id uuid primary key default gen_random_uuid(),

    name varchar(150) not null unique,

    description text,

    created_at timestamptz default now()
);


-- =========================================================
-- DOCTORS
-- =========================================================

create table doctors (
    id uuid primary key default gen_random_uuid(),

    user_id uuid not null unique
        references users(id) on delete cascade,

    specialization_id uuid
        references specializations(id),

    qualification text,

    experience_years integer default 0,

    consultation_fee decimal(10,2) default 0,

    bio text,

    rating decimal(2,1) default 0,

    online_consultation_available boolean default false,

    created_at timestamptz default now(),

    updated_at timestamptz default now()
);


-- =========================================================
-- DOCTOR HOSPITALS
-- =========================================================

create table doctor_hospitals (
    id uuid primary key default gen_random_uuid(),

    doctor_id uuid not null
        references doctors(id) on delete cascade,

    hospital_id uuid not null
        references hospitals(id) on delete cascade,

    department_id uuid
        references departments(id),

    created_at timestamptz default now(),

    unique(doctor_id, hospital_id)
);


-- =========================================================
-- HEALTHCARE SERVICES
-- =========================================================

create table services (
    id uuid primary key default gen_random_uuid(),

    name varchar(150) not null unique,

    description text,

    created_at timestamptz default now()
);


-- =========================================================
-- HOSPITAL SERVICES
-- =========================================================

create table hospital_services (
    id uuid primary key default gen_random_uuid(),

    hospital_id uuid not null
        references hospitals(id) on delete cascade,

    service_id uuid not null
        references services(id) on delete cascade,

    price decimal(10,2),

    created_at timestamptz default now(),

    unique(hospital_id, service_id)
);


-- =========================================================
-- DOCTOR AVAILABILITY
-- =========================================================

create table doctor_availability (
    id uuid primary key default gen_random_uuid(),

    doctor_id uuid not null
        references doctors(id) on delete cascade,

    hospital_id uuid not null
        references hospitals(id) on delete cascade,

    day_of_week integer not null
        check(day_of_week between 0 and 6),

    start_time time not null,

    end_time time not null,

    created_at timestamptz default now()
);


-- =========================================================
-- APPOINTMENTS
-- =========================================================

create table appointments (
    id uuid primary key default gen_random_uuid(),

    patient_id uuid not null
        references patients(id) on delete cascade,

    doctor_id uuid not null
        references doctors(id),

    hospital_id uuid not null
        references hospitals(id),

    appointment_date date not null,

    start_time time not null,

    end_time time,

    mode appointment_mode not null,

    status appointment_status default 'pending',

    meeting_link text,

    reason text,

    notes text,

    token_number varchar(50),

    created_at timestamptz default now(),

    updated_at timestamptz default now()
);


-- =========================================================
-- INDEXES
-- =========================================================

create index idx_hospitals_location
on hospitals(latitude, longitude);

create index idx_hospitals_status
on hospitals(status);

create index idx_doctors_specialization
on doctors(specialization_id);

create index idx_appointments_patient
on appointments(patient_id);

create index idx_appointments_doctor
on appointments(doctor_id);

create index idx_appointments_hospital
on appointments(hospital_id);

create index idx_appointments_date
on appointments(appointment_date);