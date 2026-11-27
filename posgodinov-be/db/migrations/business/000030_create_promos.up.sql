-- ============================================================================
-- 000030 · Promo Engine: Skema Promosi, Paket Bundling & Revisi
--
-- Mendukung diskon otomatis, paket bundling, voucher kode promo, dan
-- pelacakan revisi aturan untuk verifikasi offline POS tanpa false-flag.
-- ============================================================================

-- ── 1. Tabel Master Promosi ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS promos (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id       VARCHAR(8) NOT NULL,
    name              VARCHAR(100) NOT NULL,
    type              VARCHAR(50) NOT NULL,
    code              VARCHAR(50) NULL,
    rule              JSONB NOT NULL DEFAULT '{}'::jsonb,
    priority          INT NOT NULL DEFAULT 0,
    max_applications  INT NULL,
    quota             INT NULL,
    used_count        INT NOT NULL DEFAULT 0,
    start_at          TIMESTAMP WITH TIME ZONE NOT NULL,
    end_at            TIMESTAMP WITH TIME ZONE NULL,
    active_days       SMALLINT NOT NULL DEFAULT 127,
    start_time        TIME NULL,
    end_time          TIME NULL,
    status            VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    all_outlets       BOOLEAN NOT NULL DEFAULT TRUE,
    current_revision  INT NOT NULL DEFAULT 1,
    is_deleted        BOOLEAN NOT NULL DEFAULT FALSE,
    created_at        TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT ck_promos_type CHECK (type IN ('CODE', 'MIN_QTY', 'BUY_X_GET_Y', 'COMBO', 'PRODUCT_DISCOUNT', 'CATEGORY_DISCOUNT')),
    CONSTRAINT ck_promos_status CHECK (status IN ('ACTIVE', 'INACTIVE', 'QUOTA_EXHAUSTED')),
    CONSTRAINT ck_promos_active_days CHECK (active_days >= 1 AND active_days <= 127),
    CONSTRAINT ck_promos_max_apps CHECK (max_applications IS NULL OR max_applications >= 1),
    CONSTRAINT ck_promos_quota CHECK (quota IS NULL OR quota >= 1),
    CONSTRAINT ck_promos_used_count CHECK (used_count >= 0),
    CONSTRAINT ck_promos_current_revision CHECK (current_revision >= 1),
    CONSTRAINT ck_promos_date_range CHECK (end_at IS NULL OR end_at > start_at)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_promos_business_code
    ON promos (business_id, code)
    WHERE code IS NOT NULL AND is_deleted = false;

CREATE INDEX IF NOT EXISTS idx_promos_business_status
    ON promos (business_id, status)
    WHERE is_deleted = false;

-- ── 2. Tabel Target Outlet Promosi (Kosong = Berlaku Semua Outlet) ───────────
CREATE TABLE IF NOT EXISTS promo_outlets (
    promo_id  UUID NOT NULL REFERENCES promos(id) ON DELETE CASCADE,
    outlet_id VARCHAR(6) NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
    PRIMARY KEY (promo_id, outlet_id)
);

CREATE INDEX IF NOT EXISTS idx_promo_outlets_outlet
    ON promo_outlets (outlet_id);

-- RLS Outlet Isolation untuk promo_outlets
ALTER TABLE promo_outlets ENABLE ROW LEVEL SECURITY;
ALTER TABLE promo_outlets FORCE ROW LEVEL SECURITY;
CREATE POLICY rls_outlet_isolation ON promo_outlets
    FOR ALL
    USING (
        current_setting('app.current_outlet_id', true) IS NULL 
        OR current_setting('app.current_outlet_id', true) = '' 
        OR outlet_id = current_setting('app.current_outlet_id', true)
    );

-- ── 3. Tabel Target Produk Promosi ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS promo_products (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    promo_id    UUID NOT NULL REFERENCES promos(id) ON DELETE CASCADE,
    product_id  UUID NULL REFERENCES products(id) ON DELETE CASCADE,
    category_id UUID NULL REFERENCES product_categories(id) ON DELETE CASCADE,
    role        VARCHAR(20) NOT NULL,
    qty         INT NOT NULL DEFAULT 1,

    CONSTRAINT ck_promo_products_role CHECK (role IN ('TRIGGER', 'REWARD')),
    CONSTRAINT ck_promo_products_qty CHECK (qty >= 1),
    CONSTRAINT ck_promo_products_target CHECK (
        (product_id IS NOT NULL AND category_id IS NULL)
        OR (product_id IS NULL AND category_id IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_promo_products_promo
    ON promo_products (promo_id);

CREATE INDEX IF NOT EXISTS idx_promo_products_product
    ON promo_products (product_id)
    WHERE product_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_promo_products_category
    ON promo_products (category_id)
    WHERE category_id IS NOT NULL;

-- ── 4. Tabel Master Paket Bundling ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS promo_packages (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id       VARCHAR(8) NOT NULL,
    name              VARCHAR(100) NOT NULL,
    price             DECIMAL(15,2) NOT NULL,
    image_url         TEXT NULL,
    category_id       UUID NULL REFERENCES product_categories(id) ON DELETE SET NULL,
    start_at          TIMESTAMP WITH TIME ZONE NOT NULL,
    end_at            TIMESTAMP WITH TIME ZONE NULL,
    active_days       SMALLINT NOT NULL DEFAULT 127,
    start_time        TIME NULL,
    end_time          TIME NULL,
    status            VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    all_outlets       BOOLEAN NOT NULL DEFAULT TRUE,
    current_revision  INT NOT NULL DEFAULT 1,
    is_deleted        BOOLEAN NOT NULL DEFAULT FALSE,
    created_at        TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT ck_promo_packages_price CHECK (price >= 0),
    CONSTRAINT ck_promo_packages_status CHECK (status IN ('ACTIVE', 'INACTIVE')),
    CONSTRAINT ck_promo_packages_active_days CHECK (active_days >= 1 AND active_days <= 127),
    CONSTRAINT ck_promo_packages_current_revision CHECK (current_revision >= 1),
    CONSTRAINT ck_promo_packages_date_range CHECK (end_at IS NULL OR end_at > start_at)
);

CREATE INDEX IF NOT EXISTS idx_promo_packages_business_status
    ON promo_packages (business_id, status)
    WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS idx_promo_packages_category
    ON promo_packages (category_id)
    WHERE category_id IS NOT NULL;

-- ── 5. Tabel Target Outlet Paket Bundling ────────────────────────────────────
CREATE TABLE IF NOT EXISTS promo_package_outlets (
    package_id UUID NOT NULL REFERENCES promo_packages(id) ON DELETE CASCADE,
    outlet_id  VARCHAR(6) NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
    PRIMARY KEY (package_id, outlet_id)
);

CREATE INDEX IF NOT EXISTS idx_promo_package_outlets_outlet
    ON promo_package_outlets (outlet_id);

-- RLS Outlet Isolation untuk promo_package_outlets
ALTER TABLE promo_package_outlets ENABLE ROW LEVEL SECURITY;
ALTER TABLE promo_package_outlets FORCE ROW LEVEL SECURITY;
CREATE POLICY rls_outlet_isolation ON promo_package_outlets
    FOR ALL
    USING (
        current_setting('app.current_outlet_id', true) IS NULL 
        OR current_setting('app.current_outlet_id', true) = '' 
        OR outlet_id = current_setting('app.current_outlet_id', true)
    );

-- ── 6. Tabel Komponen Anak Paket Bundling ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS promo_package_items (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    package_id UUID NOT NULL REFERENCES promo_packages(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    qty        INT NOT NULL DEFAULT 1,

    CONSTRAINT ck_promo_package_items_qty CHECK (qty >= 1),
    CONSTRAINT uq_promo_package_items UNIQUE (package_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_promo_package_items_package
    ON promo_package_items (package_id);

CREATE INDEX IF NOT EXISTS idx_promo_package_items_product
    ON promo_package_items (product_id);

-- ── 7. Tabel Riwayat Revisi Promosi & Paket ──────────────────────────────────
CREATE TABLE IF NOT EXISTS promo_revisions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    promo_id        UUID NULL REFERENCES promos(id) ON DELETE CASCADE,
    package_id      UUID NULL REFERENCES promo_packages(id) ON DELETE CASCADE,
    revision        INT NOT NULL,
    snapshot        JSONB NOT NULL,
    outlet_versions JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT ck_promo_revisions_target CHECK (
        (promo_id IS NOT NULL AND package_id IS NULL)
        OR (promo_id IS NULL AND package_id IS NOT NULL)
    ),
    CONSTRAINT ck_promo_revisions_revision CHECK (revision >= 1)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_promo_revisions_promo
    ON promo_revisions (promo_id, revision)
    WHERE promo_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_promo_revisions_package
    ON promo_revisions (package_id, revision)
    WHERE package_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_promo_revisions_promo_rev
    ON promo_revisions (promo_id, revision DESC)
    WHERE promo_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_promo_revisions_package_rev
    ON promo_revisions (package_id, revision DESC)
    WHERE package_id IS NOT NULL;

-- ── 8. Kolom Baru pada Transaksi Penjualan ────────────────────────────────────
ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS subtotal_amount    DECIMAL(15,2),
    ADD COLUMN IF NOT EXISTS discount_amount    DECIMAL(15,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS promo_code         VARCHAR(50) NULL,
    ADD COLUMN IF NOT EXISTS master_data_version BIGINT NULL;

-- Backfill subtotal_amount = total_amount untuk data transaksi lawas
UPDATE transactions
SET subtotal_amount = total_amount
WHERE subtotal_amount IS NULL;

ALTER TABLE transactions
    ALTER COLUMN subtotal_amount SET DEFAULT 0,
    ALTER COLUMN subtotal_amount SET NOT NULL;

ALTER TABLE transactions
    DROP CONSTRAINT IF EXISTS ck_transactions_subtotal;
ALTER TABLE transactions
    ADD CONSTRAINT ck_transactions_subtotal CHECK (subtotal_amount >= 0);

ALTER TABLE transactions
    DROP CONSTRAINT IF EXISTS ck_transactions_discount;
ALTER TABLE transactions
    ADD CONSTRAINT ck_transactions_discount CHECK (discount_amount >= 0);

-- ── 9. Kolom Baru pada Baris Item Transaksi ───────────────────────────────────
ALTER TABLE transaction_items
    ADD COLUMN IF NOT EXISTS discount_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS promo_id        UUID NULL REFERENCES promos(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS package_id      UUID NULL REFERENCES promo_packages(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS parent_item_id  UUID NULL REFERENCES transaction_items(id) ON DELETE CASCADE;

ALTER TABLE transaction_items
    ALTER COLUMN product_id DROP NOT NULL;

ALTER TABLE transaction_items
    DROP CONSTRAINT IF EXISTS ck_transaction_items_discount;
ALTER TABLE transaction_items
    ADD CONSTRAINT ck_transaction_items_discount CHECK (discount_amount >= 0);

CREATE INDEX IF NOT EXISTS idx_transaction_items_promo
    ON transaction_items (promo_id)
    WHERE promo_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transaction_items_package
    ON transaction_items (package_id)
    WHERE package_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transaction_items_parent_item
    ON transaction_items (parent_item_id)
    WHERE parent_item_id IS NOT NULL;

-- ── 10. Tabel Rekam Bukti Diskon & Promosi Transaksi ──────────────────────────
CREATE TABLE IF NOT EXISTS transaction_promos (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id         UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    promo_id               UUID NULL REFERENCES promos(id) ON DELETE SET NULL,
    package_id             UUID NULL REFERENCES promo_packages(id) ON DELETE SET NULL,
    revision_id            UUID NULL REFERENCES promo_revisions(id) ON DELETE SET NULL,
    type                   VARCHAR(50) NOT NULL,
    code                   VARCHAR(50) NULL,
    name                   VARCHAR(100) NOT NULL,
    rule_snapshot          JSONB NOT NULL DEFAULT '{}'::jsonb,
    discount_amount        DECIMAL(15,2) NOT NULL DEFAULT 0,
    applications           INT NOT NULL DEFAULT 1,
    server_discount_amount DECIMAL(15,2) NULL,
    is_flagged             BOOLEAN NOT NULL DEFAULT FALSE,
    flag_reason            VARCHAR(100) NULL,
    created_at             TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT ck_tx_promos_discount CHECK (discount_amount >= 0),
    CONSTRAINT ck_tx_promos_applications CHECK (applications >= 1),
    CONSTRAINT ck_tx_promos_server_discount CHECK (server_discount_amount IS NULL OR server_discount_amount >= 0)
);

CREATE INDEX IF NOT EXISTS idx_transaction_promos_transaction
    ON transaction_promos (transaction_id);

CREATE INDEX IF NOT EXISTS idx_transaction_promos_promo
    ON transaction_promos (promo_id)
    WHERE promo_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transaction_promos_package
    ON transaction_promos (package_id)
    WHERE package_id IS NOT NULL;
