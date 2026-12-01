-- M24: Pengaturan prefix kode struk dan templat desain struk per outlet
ALTER TABLE outlets
    ADD COLUMN IF NOT EXISTS receipt_prefix VARCHAR(6) NOT NULL DEFAULT 'GNV',
    ADD COLUMN IF NOT EXISTS receipt_template JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE outlets
    DROP CONSTRAINT IF EXISTS ck_outlets_receipt_prefix;

ALTER TABLE outlets
    ADD CONSTRAINT ck_outlets_receipt_prefix CHECK (receipt_prefix ~ '^[A-Z0-9]{2,6}$');
