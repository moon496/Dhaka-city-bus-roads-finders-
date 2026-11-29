
const reportForm = document.getElementById("reportForm");

const descriptionInput = document.getElementById("description");
const charCount = document.getElementById("charCount");

const reportMessage = document.getElementById("reportMessage");
const submitButton = document.getElementById("submitButton");

// API URL
function getApiBase() {
    const host = window.location.hostname;
    const protocol = window.location.protocol;

    if (host.endsWith(".app.github.dev")) {
        return protocol + "//" +
            host.replace(/-\d+\./, "-8000.") + "/api";
    }

    return protocol + "//" + host + ":8000/api";
}

// Character counter
descriptionInput.addEventListener("input", function () {
    charCount.textContent = descriptionInput.value.length;
});

// Submit report
reportForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const reportType =
        document.getElementById("reportType").value;

    const relatedItem =
        document.getElementById("relatedItem").value.trim();

    const description =
        descriptionInput.value.trim();

    const contactEmail =
        document.getElementById("contactEmail").value.trim();

    if (description.length < 10 || description.length > 1000) {
        reportMessage.style.color = "#c0392b";
        reportMessage.textContent =
            "Description must contain 10 to 1000 characters.";
        return;
    }

    const reportData = {
        reportType,
        relatedItem,
        description,
        contactEmail
    };

    submitButton.disabled = true;
    submitButton.textContent = "Submitting...";

    reportMessage.textContent = "";

    try {
        const response = await fetch(getApiBase() + "/reports", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(reportData)
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(
                result.message || "Report submission failed."
            );
        }

        reportMessage.style.color = "#16835b";

        reportMessage.textContent =
            "Report submitted successfully! Reference ID: " +
            result.report.report_id +
            ". Status: " + result.report.status + ".";

        reportForm.reset();
        charCount.textContent = "0";

    } catch (error) {
        console.error("Report submission error:", error);

        reportMessage.style.color = "#c0392b";
        reportMessage.textContent = error.message ||
            "Unable to submit report. Please try again.";

    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Submit Report →";
    }
});

// Footer year
document.getElementById("currentYear").textContent =
    new Date().getFullYear();
