-- ==========================================
-- MEDICONNECT TEST DATA
-- ==========================================

insert into hospitals (
    name,
    description,
    phone,
    email,
    address,
    city,
    state,
    pincode,
    latitude,
    longitude,
    emergency_available,
    icu_available,
    ambulance_available,
    pharmacy_available,
    laboratory_available,
    status
)
values

(
    'MediCare Hospital',
    'Multi-specialty hospital providing general and emergency healthcare services.',
    '+91 9000000001',
    'contact@medicare.example',
    'Main Road',
    'Vijayawada',
    'Andhra Pradesh',
    '520001',
    16.5062,
    80.6480,
    true,
    true,
    true,
    true,
    true,
    'approved'
),

(
    'City Care Hospital',
    'General hospital with outpatient, laboratory and emergency services.',
    '+91 9000000002',
    'contact@citycare.example',
    'MG Road',
    'Vijayawada',
    'Andhra Pradesh',
    '520010',
    16.5193,
    80.6305,
    true,
    false,
    true,
    true,
    true,
    'approved'
),

(
    'Sunrise Medical Center',
    'Healthcare center offering general medicine and specialist consultations.',
    '+91 9000000003',
    'contact@sunrise.example',
    'Benz Circle',
    'Vijayawada',
    'Andhra Pradesh',
    '520008',
    16.5100,
    80.6710,
    false,
    false,
    false,
    true,
    true,
    'approved'
);