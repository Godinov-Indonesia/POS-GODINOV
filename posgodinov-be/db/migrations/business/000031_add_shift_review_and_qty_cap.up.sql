-- M21: Review queue asinkron untuk Void/Return/SecurityEvent + kolom status review.
ALTER TABLE void_logs
    ADD COLUMN IF NOT EXISTS review_status VARCHAR(24) NOT NULL DEFAULT 'NONE',
    ADD COLUMN IF NOT EXISTS reviewed_by   TEXT,
    ADD COLUMN IF NOT EXISTS reviewed_at   TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS review_notes  TEXT NOT NULL DEFAULT '';

ALTER TABLE returns
    ADD COLUMN IF NOT EXISTS review_status VARCHAR(24) NOT NULL DEFAULT 'NONE',
    ADD COLUMN IF NOT EXISTS reviewed_by   TEXT,
    ADD COLUMN IF NOT EXISTS reviewed_at   TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS review_notes  TEXT NOT NULL DEFAULT '';

ALTER TABLE pos_security_events
    ADD COLUMN IF NOT EXISTS review_status VARCHAR(24) NOT NULL DEFAULT 'NONE',
    ADD COLUMN IF NOT EXISTS reviewed_by   TEXT,
    ADD COLUMN IF NOT EXISTS reviewed_at   TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS review_notes  TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_void_logs_shift_review
    ON void_logs (shift_id, review_status) WHERE review_status = 'NEEDS_REVIEW';

CREATE INDEX IF NOT EXISTS idx_returns_shift_review
    ON returns (shift_id, review_status) WHERE review_status = 'NEEDS_REVIEW';

CREATE INDEX IF NOT EXISTS idx_sec_events_shift_review
    ON pos_security_events (shift_id, review_status) WHERE review_status = 'NEEDS_REVIEW';
