DROP INDEX IF EXISTS idx_sec_events_shift_review;
DROP INDEX IF EXISTS idx_returns_shift_review;
DROP INDEX IF EXISTS idx_void_logs_shift_review;

ALTER TABLE pos_security_events
    DROP COLUMN IF EXISTS review_notes,
    DROP COLUMN IF EXISTS reviewed_at,
    DROP COLUMN IF EXISTS reviewed_by,
    DROP COLUMN IF EXISTS review_status;

ALTER TABLE returns
    DROP COLUMN IF EXISTS review_notes,
    DROP COLUMN IF EXISTS reviewed_at,
    DROP COLUMN IF EXISTS reviewed_by,
    DROP COLUMN IF EXISTS review_status;

ALTER TABLE void_logs
    DROP COLUMN IF EXISTS review_notes,
    DROP COLUMN IF EXISTS reviewed_at,
    DROP COLUMN IF EXISTS reviewed_by,
    DROP COLUMN IF EXISTS review_status;
