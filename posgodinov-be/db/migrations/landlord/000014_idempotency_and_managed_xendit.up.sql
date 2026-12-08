-- Landlord Migration 000014: Idempotency-Key store & Xendit xenPlatform Managed Sub-Account tracking

CREATE TABLE IF NOT EXISTS idempotency_keys (
    scope_key             VARCHAR(200) NOT NULL,
    idempotency_key       VARCHAR(128) NOT NULL,
    request_hash          CHAR(64) NOT NULL,
    status                VARCHAR(16) NOT NULL DEFAULT 'IN_PROGRESS' CHECK (status IN ('IN_PROGRESS', 'COMPLETED')),
    response_status       INT NULL,
    response_body         BYTEA NULL,
    response_content_type VARCHAR(64) NULL,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at            TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (scope_key, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires_at
    ON idempotency_keys (expires_at);

ALTER TABLE businesses
    ADD COLUMN IF NOT EXISTS xendit_account_type   VARCHAR(16) NOT NULL DEFAULT 'MANAGED',
    ADD COLUMN IF NOT EXISTS xendit_account_status VARCHAR(32) NULL,
    ADD COLUMN IF NOT EXISTS xendit_account_email  VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS xendit_invited_at     TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS xendit_synced_at      TIMESTAMPTZ NULL;
