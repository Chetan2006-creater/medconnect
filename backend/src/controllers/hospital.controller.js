
const supabase = require("../config/supabase");

// =====================================================
// GET ALL HOSPITALS
// GET /api/hospitals
// =====================================================

const getHospitals = async (req, res) => {
    try {
        const { data, error } = await supabase
            .from("hospitals")
            .select("*")
            .eq("status", "approved")
            .order("created_at", { ascending: false });

        if (error) {
            console.error("Supabase error:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to fetch hospitals",
                error: error.message
            });
        }

        return res.status(200).json({
            success: true,
            count: data.length,
            data
        });

    } catch (error) {
        console.error("Server error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// =====================================================
// GET HOSPITAL BY ID
// GET /api/hospitals/:id
// =====================================================

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const getHospitalById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!id || !UUID_REGEX.test(id)) {
            return res.status(400).json({
                success: false,
                message: "A valid hospital ID is required"
            });
        }

        // ---------------------------------------------
        // Hospital + its departments + its services
        // ---------------------------------------------

        const { data: hospital, error } = await supabase
            .from("hospitals")
            .select(`
                *,
                hospital_departments (
                    departments ( id, name, description )
                ),
                hospital_services (
                    price,
                    services ( id, name, description )
                )
            `)
            .eq("id", id)
            .eq("status", "approved")
            .maybeSingle();

        if (error) {
            console.error("Supabase error:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to fetch hospital details"
            });
        }

        if (!hospital) {
            return res.status(404).json({
                success: false,
                message: "Hospital not found"
            });
        }

        // ---------------------------------------------
        // Doctors working here + their weekly availability
        // (hospital_doctors is the safe public view)
        // ---------------------------------------------

        const [doctorsResult, availabilityResult] = await Promise.all([
            supabase
                .from("hospital_doctors")
                .select("*")
                .eq("hospital_id", id)
                .order("full_name", { ascending: true }),

            supabase
                .from("doctor_availability")
                .select("doctor_id, day_of_week, start_time, end_time")
                .eq("hospital_id", id)
                .order("day_of_week", { ascending: true })
                .order("start_time", { ascending: true })
        ]);

        if (doctorsResult.error || availabilityResult.error) {
            console.error(
                "Supabase doctors error:",
                doctorsResult.error || availabilityResult.error
            );

            return res.status(500).json({
                success: false,
                message: "Failed to fetch hospital details"
            });
        }

        const availability = availabilityResult.data || [];

        const doctors = (doctorsResult.data || []).map(doctor => ({
            ...doctor,
            availability: availability.filter(
                slot => slot.doctor_id === doctor.doctor_id
            )
        }));

        // ---------------------------------------------
        // Flatten join tables into simple arrays
        // ---------------------------------------------

        const { hospital_departments, hospital_services, ...hospitalInfo } =
            hospital;

        const departments = (hospital_departments || [])
            .map(item => item.departments)
            .filter(Boolean);

        const services = (hospital_services || [])
            .map(item =>
                item.services
                    ? { ...item.services, price: item.price }
                    : null
            )
            .filter(Boolean);

        return res.status(200).json({
            success: true,
            data: {
                ...hospitalInfo,
                departments,
                services,
                doctors
            }
        });

    } catch (error) {
        console.error("Server error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// =====================================================
// SEARCH HOSPITALS
// GET /api/hospitals/search?q=blood
// =====================================================

const searchHospitals = async (req, res) => {
    try {
        const searchTerm = (req.query.q || "")
            .trim()
            .toLowerCase();

        // ---------------------------------------------
        // STEP 1: FETCH REQUIRED DATABASE TABLES
        // ---------------------------------------------

        const [
            hospitalsResult,
            departmentsResult,
            hospitalDepartmentsResult,
            servicesResult,
            hospitalServicesResult
        ] = await Promise.all([

            supabase
                .from("hospitals")
                .select("*")
                .eq("status", "approved"),

            supabase
                .from("departments")
                .select("*"),

            supabase
                .from("hospital_departments")
                .select("hospital_id, department_id"),

            supabase
                .from("services")
                .select("*"),

            supabase
                .from("hospital_services")
                .select("hospital_id, service_id, price")
        ]);

        // ---------------------------------------------
        // STEP 2: CHECK DATABASE ERRORS
        // ---------------------------------------------

        const results = [
            hospitalsResult,
            departmentsResult,
            hospitalDepartmentsResult,
            servicesResult,
            hospitalServicesResult
        ];

        const failedQuery = results.find(
            result => result.error
        );

        if (failedQuery) {
            console.error(
                "Supabase search error:",
                failedQuery.error
            );

            return res.status(500).json({
                success: false,
                message: "Failed to search hospital information",
                error: failedQuery.error.message
            });
        }

        // ---------------------------------------------
        // STEP 3: STORE DATABASE RESULTS
        // ---------------------------------------------

        const hospitals = hospitalsResult.data || [];
        const departments = departmentsResult.data || [];
        const hospitalDepartments =
            hospitalDepartmentsResult.data || [];

        const services = servicesResult.data || [];
        const hospitalServices =
            hospitalServicesResult.data || [];

        // ---------------------------------------------
        // STEP 4: BUILD HOSPITAL OBJECTS
        // INCLUDING DEPARTMENTS AND SERVICES
        // ---------------------------------------------

        let matchedHospitals = hospitals.map(hospital => {

            // Find departments belonging to this hospital
            const departmentLinks = hospitalDepartments.filter(
                item => item.hospital_id === hospital.id
            );

            const hospitalDepartmentList = departmentLinks
                .map(link => {
                    return departments.find(
                        dept => dept.id === link.department_id
                    );
                })
                .filter(Boolean);


            // Find services belonging to this hospital
            const serviceLinks = hospitalServices.filter(
                item => item.hospital_id === hospital.id
            );

            const hospitalServiceList = serviceLinks
                .map(link => {

                    const service = services.find(
                        item => item.id === link.service_id
                    );

                    if (!service) {
                        return null;
                    }

                    return {
                        ...service,
                        price: link.price
                    };
                })
                .filter(Boolean);


            // Return complete hospital information
            return {
                ...hospital,
                departments: hospitalDepartmentList,
                services: hospitalServiceList
            };
        });

        // ---------------------------------------------
        // STEP 5: FILTER BY SEARCH TERM
        // HOSPITAL NAME / DEPARTMENT / SERVICE
        // ---------------------------------------------

        if (searchTerm) {

            matchedHospitals = matchedHospitals.filter(
                hospital => {

                    const hospitalName =
                        (hospital.name || "").toLowerCase();

                    const departmentMatch =
                        hospital.departments.some(dept =>
                            (dept.name || "")
                                .toLowerCase()
                                .includes(searchTerm)
                        );

                    const serviceMatch =
                        hospital.services.some(service =>
                            (service.name || "")
                                .toLowerCase()
                                .includes(searchTerm)
                        );

                    return (
                        hospitalName.includes(searchTerm) ||
                        departmentMatch ||
                        serviceMatch
                    );
                }
            );
        }

        // ---------------------------------------------
        // STEP 6: SEND RESPONSE
        // ---------------------------------------------

        return res.status(200).json({
            success: true,
            count: matchedHospitals.length,
            search: searchTerm || null,
            data: matchedHospitals
        });

    } catch (error) {

        console.error(
            "Hospital search error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// =====================================================
// EXPORT CONTROLLERS
// =====================================================

module.exports = {
    getHospitals,
    getHospitalById,
    searchHospitals
};
