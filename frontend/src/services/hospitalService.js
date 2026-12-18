const API_URL =
    import.meta.env.VITE_API_URL || "http://localhost:5000/api";


// ============================================
// GET ALL HOSPITALS
// ============================================

export const getHospitals = async () => {
    try {
        const response = await fetch(`${API_URL}/hospitals`);

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.message || "Failed to fetch hospitals"
            );
        }

        return result.data || [];

    } catch (error) {
        console.error("Get hospitals error:", error);
        throw error;
    }
};


// ============================================
// SEARCH HOSPITALS
// ============================================

export const searchHospitals = async (searchTerm = "") => {
    try {
        const response = await fetch(
            `${API_URL}/hospitals/search?q=${encodeURIComponent(searchTerm)}`
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.message || "Failed to fetch hospitals"
            );
        }

        return result.data || [];

    } catch (error) {
        console.error("Hospital search error:", error);
        throw error;
    }
};


// ============================================
// GET HOSPITAL BY ID
// ============================================

export const getHospitalById = async (hospitalId) => {
    try {
        const response = await fetch(
            `${API_URL}/hospitals/${hospitalId}`
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.message || "Failed to fetch hospital details"
            );
        }

        return result.data;

    } catch (error) {
        console.error("Get hospital details error:", error);
        throw error;
    }
};


// ============================================
// EXPORT API URL
// ============================================

export { API_URL };