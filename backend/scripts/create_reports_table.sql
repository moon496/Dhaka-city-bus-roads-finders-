
CREATE TABLE IF NOT EXISTS reports (
    report_id SERIAL PRIMARY KEY,

    report_type VARCHAR(100) NOT NULL,

    related_item VARCHAR(200),

    description TEXT NOT NULL,

    contact_email VARCHAR(254),

    status VARCHAR(30) NOT NULL DEFAULT 'Pending',

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT valid_report_status
        CHECK (status IN ('Pending', 'Under Review', 'Resolved')),

    CONSTRAINT valid_description_length
        CHECK (char_length(description) BETWEEN 10 AND 1000)
);

CREATE INDEX IF NOT EXISTS idx_reports_status
ON reports(status);

CREATE INDEX IF NOT EXISTS idx_reports_created_at
ON reports(created_at);
