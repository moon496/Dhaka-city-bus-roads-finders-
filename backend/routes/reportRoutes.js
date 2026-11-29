
const express = require("express");
const router = express.Router();
const pool = require("../config/db");

// Allow a maximum of 5 reports per IP per hour.
const reportAttempts = new Map();

const ALLOWED_REPORT_TYPES = [
    "Wrong bus stop order",
    "Missing bus stop",
    "Missing bus service",
    "Changed or discontinued service",
    "Other"
];

router.post("/reports", async (req, res) => {
    try {
        const {
            reportType,
            relatedItem,
            description,
            contactEmail
        } = req.body || {};

        // Validate report type
        if (!ALLOWED_REPORT_TYPES.includes(reportType)) {
            return res.status(400).json({
                success: false,
                message: "Please select a valid report type."
            });
        }

        // Validate description
        if (
            typeof description !== "string" ||
            description.trim().length < 10 ||
            description.trim().length > 1000
        ) {
            return res.status(400).json({
                success: false,
                message: "Description must be between 10 and 1000 characters."
            });
        }

        // Validate optional related item
        if (
            relatedItem !== undefined &&
            (typeof relatedItem !== "string" ||
             relatedItem.trim().length > 200)
        ) {
            return res.status(400).json({
                success: false,
                message: "Related bus or stop name is invalid."
            });
        }

        // Validate optional email
        const email = typeof contactEmail === "string"
            ? contactEmail.trim()
            : "";

        if (
            email.length > 254 ||
            (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid email address."
            });
        }

        // Rate limit: 5 reports per IP in one hour
        const clientIP = req.ip;
        const now = Date.now();
        const oneHour = 60 * 60 * 1000;

        const previous = reportAttempts.get(clientIP) || [];
        const recent = previous.filter(
            time => now - time < oneHour
        );

        if (recent.length >= 5) {
            return res.status(429).json({
                success: false,
                message: "Report limit reached. Please try again later."
            });
        }

        // Save report in PostgreSQL
        const query = `
            INSERT INTO reports
            (report_type, related_item, description, contact_email)
            VALUES ($1, $2, $3, $4)
            RETURNING report_id, status, created_at;
        `;

        const result = await pool.query(query, [
            reportType,
            relatedItem ? relatedItem.trim() : null,
            description.trim(),
            email || null
        ]);

        recent.push(now);
        reportAttempts.set(clientIP, recent);

        return res.status(201).json({
            success: true,
            message: "Your report has been submitted successfully.",
            report: result.rows[0]
        });

    } catch (error) {
        console.error("Report submission error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to submit your report. Please try again."
        });
    }
});

module.exports = router;
