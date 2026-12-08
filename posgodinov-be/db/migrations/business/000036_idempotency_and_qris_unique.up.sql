-- Business Tenant Migration 000036: Idempotency-Key store & POS QRIS active transaction uniqueness guard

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

CREATE UNIQUE INDEX IF NOT EXISTS uq_pos_payment_intents_active_tx
    ON pos_payment_intents (outlet_id, transaction_id)
    WHERE transaction_id IS NOT NULL AND status IN ('PENDING', 'PAID');
