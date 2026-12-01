ALTER TABLE outlets
    DROP CONSTRAINT IF EXISTS ck_outlets_receipt_prefix,
    DROP COLUMN IF EXISTS receipt_template,
    DROP COLUMN IF EXISTS receipt_prefix;
