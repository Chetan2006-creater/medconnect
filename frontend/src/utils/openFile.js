import { getSignedFileUrl } from "../services/recordService";

// Opens a private file in a new tab using a short-lived link.
// The tab is opened first so the browser does not block it as a popup.
export const openRecordFile = async (filePath) => {

    const newTab = window.open("about:blank", "_blank");

    try {
        const url = await getSignedFileUrl(filePath);

        if (newTab) {
            newTab.location.href = url;
        } else {
            window.location.href = url;
        }

    } catch (error) {

        if (newTab) {
            newTab.close();
        }

        throw error;
    }
};
