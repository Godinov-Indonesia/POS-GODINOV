ALTER TABLE businesses
    DROP COLUMN IF EXISTS xendit_synced_at,
    DROP COLUMN IF EXISTS xendit_invited_at,
    DROP COLUMN IF EXISTS xendit_account_email,
    DROP COLUMN IF EXISTS xendit_account_status,
    DROP COLUMN IF EXISTS xendit_account_type;

DROP INDEX IF EXISTS idx_idempotency_keys_expires_at;
DROP TABLE IF EXISTS idempotency_keys;
