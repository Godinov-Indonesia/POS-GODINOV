CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Suppliers (Akun, Verifikasi Landlord, Static Mock VA, Saldo Ad Credits)
CREATE TABLE IF NOT EXISTS suppliers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    company_name VARCHAR(200) NOT NULL,
    pic_name VARCHAR(150) NOT NULL,
    phone VARCHAR(40) NOT NULL,
    address TEXT NOT NULL DEFAULT '',
    city VARCHAR(100) NOT NULL DEFAULT '',
    logo_url TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',

    verification_status VARCHAR(30) NOT NULL DEFAULT 'PENDING_VERIFICATION'
        CHECK (verification_status IN ('PENDING_VERIFICATION', 'VERIFIED', 'REJECTED', 'SUSPENDED')),
    rejection_reason TEXT NOT NULL DEFAULT '',
    verified_by UUID NULL,
    verified_at TIMESTAMPTZ NULL,

    static_va_bank VARCHAR(30) NOT NULL DEFAULT 'BCA',
    static_va_number VARCHAR(40) NOT NULL,
    static_va_account_name VARCHAR(120) NOT NULL,
    payment_instructions TEXT NOT NULL DEFAULT 'Transfer sesuai total tagihan ke nomor Virtual Account di atas, lalu klik Saya Sudah Bayar.',

    ad_credit_balance BIGINT NOT NULL DEFAULT 0 CHECK (ad_credit_balance >= 0),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_suppliers_verification_status ON suppliers (verification_status, created_at DESC);

-- 2. Supplier Products (Katalog + Review Listing Landlord)
CREATE TABLE IF NOT EXISTS supplier_products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    sku VARCHAR(64) NOT NULL DEFAULT '',
    name VARCHAR(200) NOT NULL,
    category VARCHAR(80) NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    unit_label VARCHAR(40) NOT NULL,
    suggested_base_unit VARCHAR(30) NOT NULL DEFAULT 'pcs',
    suggested_base_qty DOUBLE PRECISION NOT NULL DEFAULT 1 CHECK (suggested_base_qty > 0),
    price DOUBLE PRECISION NOT NULL CHECK (price > 0),
    min_order_qty INT NOT NULL DEFAULT 1 CHECK (min_order_qty >= 1),
    stock_qty INT NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),

    approval_status VARCHAR(30) NOT NULL DEFAULT 'PENDING_APPROVAL'
        CHECK (approval_status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'TAKEDOWN')),
    rejection_reason TEXT NOT NULL DEFAULT '',
    reviewed_by UUID NULL,
    reviewed_at TIMESTAMPTZ NULL,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    deleted_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_supplier_products_active
    ON supplier_products (supplier_id, approval_status, is_active)
    WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_supplier_products_name_lower
    ON supplier_products (LOWER(name))
    WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_supplier_products_approval
    ON supplier_products (approval_status, created_at DESC)
    WHERE deleted_at IS NULL;

-- 3. Supplier Credit Transactions (Immutable Ledger)
CREATE TABLE IF NOT EXISTS supplier_credit_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    tx_type VARCHAR(30) NOT NULL
        CHECK (tx_type IN ('LANDLORD_GRANT', 'MOCK_TOPUP', 'AD_IMPRESSION', 'AD_CLICK', 'REFUND', 'ADJUSTMENT')),
    amount BIGINT NOT NULL,
    balance_after BIGINT NOT NULL CHECK (balance_after >= 0),
    reference_type VARCHAR(30) NOT NULL DEFAULT '',
    reference_id UUID NULL,
    note TEXT NOT NULL DEFAULT '',
    created_by UUID NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_supplier_credit_tx_supplier
    ON supplier_credit_transactions (supplier_id, created_at DESC);

-- 4. Supplier Ads (Campaign Promosi + Approval Landlord + Budget Credits)
CREATE TABLE IF NOT EXISTS supplier_ads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    supplier_product_id UUID NOT NULL REFERENCES supplier_products(id) ON DELETE CASCADE,
    title VARCHAR(140) NOT NULL,
    subtitle VARCHAR(260) NOT NULL DEFAULT '',
    image_url TEXT NOT NULL,
    cta_label VARCHAR(40) NOT NULL DEFAULT 'Pesan Sekarang',
    placement VARCHAR(30) NOT NULL
        CHECK (placement IN ('PO_HERO_CAROUSEL', 'DASHBOARD_CAROUSEL', 'DASHBOARD_POPUP')),

    approval_status VARCHAR(30) NOT NULL DEFAULT 'PENDING_APPROVAL'
        CHECK (approval_status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'PAUSED', 'TAKEDOWN')),
    rejection_reason TEXT NOT NULL DEFAULT '',
    reviewed_by UUID NULL,
    reviewed_at TIMESTAMPTZ NULL,

    cost_per_impression INT NOT NULL DEFAULT 1 CHECK (cost_per_impression >= 0),
    cost_per_click INT NOT NULL DEFAULT 5 CHECK (cost_per_click >= 0),
    daily_budget_credits BIGINT NULL CHECK (daily_budget_credits IS NULL OR daily_budget_credits > 0),
    total_budget_credits BIGINT NULL CHECK (total_budget_credits IS NULL OR total_budget_credits > 0),
    spent_credits BIGINT NOT NULL DEFAULT 0 CHECK (spent_credits >= 0),
    impression_count BIGINT NOT NULL DEFAULT 0 CHECK (impression_count >= 0),
    click_count BIGINT NOT NULL DEFAULT 0 CHECK (click_count >= 0),

    priority INT NOT NULL DEFAULT 0,
    skip_delay_seconds INT NOT NULL DEFAULT 3 CHECK (skip_delay_seconds >= 0),
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_supplier_ads_serving
    ON supplier_ads (placement, approval_status, is_active, starts_at, ends_at);
CREATE INDEX IF NOT EXISTS idx_supplier_ads_supplier
    ON supplier_ads (supplier_id, created_at DESC);

-- 5. Supplier Ad Events (Concurrency-Safe Hourly Dedup & Audit)
CREATE TABLE IF NOT EXISTS supplier_ad_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ad_id UUID NOT NULL REFERENCES supplier_ads(id) ON DELETE CASCADE,
    business_id UUID NOT NULL,
    event_type VARCHAR(15) NOT NULL CHECK (event_type IN ('IMPRESSION', 'CLICK')),
    hour_bucket TIMESTAMPTZ NOT NULL,
    billed_credits INT NOT NULL DEFAULT 0 CHECK (billed_credits >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_supplier_ad_events_hourly UNIQUE (ad_id, business_id, event_type, hour_bucket)
);

CREATE INDEX IF NOT EXISTS idx_supplier_ad_events_ad_created
    ON supplier_ad_events (ad_id, created_at DESC);

-- 6. Purchase Orders
CREATE TABLE IF NOT EXISTS purchase_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    po_number VARCHAR(40) NOT NULL UNIQUE,
    business_id UUID NOT NULL,
    business_name_snapshot VARCHAR(160) NOT NULL DEFAULT '',
    outlet_id UUID NOT NULL,
    outlet_name_snapshot VARCHAR(160) NOT NULL DEFAULT '',
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,

    status VARCHAR(25) NOT NULL DEFAULT 'AWAITING_PAYMENT'
        CHECK (status IN ('AWAITING_PAYMENT', 'PAID', 'PROCESSING', 'SHIPPED', 'RECEIVED', 'CANCELLED')),
    subtotal DOUBLE PRECISION NOT NULL CHECK (subtotal >= 0),
    shipping_fee DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (shipping_fee >= 0),
    total_amount DOUBLE PRECISION NOT NULL CHECK (total_amount >= 0),

    payment_va_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    payment_method VARCHAR(30) NOT NULL DEFAULT 'MOCK_STATIC_VA',
    paid_at TIMESTAMPTZ NULL,

    shipped_at TIMESTAMPTZ NULL,
    courier_name VARCHAR(80) NOT NULL DEFAULT '',
    tracking_number VARCHAR(100) NOT NULL DEFAULT '',
    shipping_note TEXT NOT NULL DEFAULT '',

    received_at TIMESTAMPTZ NULL,
    received_by UUID NULL,
    restock_synced_at TIMESTAMPTZ NULL,
    restock_idempotency_key VARCHAR(80) NULL UNIQUE,

    owner_notes TEXT NOT NULL DEFAULT '',
    cancelled_reason TEXT NOT NULL DEFAULT '',
    cancelled_by_role VARCHAR(20) NOT NULL DEFAULT '',
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_po_business_outlet ON purchase_orders (business_id, outlet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_po_supplier_status ON purchase_orders (supplier_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_po_business_supplier ON purchase_orders (business_id, supplier_id, status);

-- 7. Purchase Order Items
CREATE TABLE IF NOT EXISTS purchase_order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    po_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    supplier_product_id UUID NOT NULL REFERENCES supplier_products(id) ON DELETE RESTRICT,
    product_name_snapshot VARCHAR(200) NOT NULL,
    unit_label_snapshot VARCHAR(40) NOT NULL,
    unit_price_snapshot DOUBLE PRECISION NOT NULL CHECK (unit_price_snapshot > 0),
    ordered_qty INT NOT NULL CHECK (ordered_qty > 0),
    received_qty INT NULL CHECK (received_qty IS NULL OR received_qty >= 0),
    subtotal DOUBLE PRECISION NOT NULL CHECK (subtotal >= 0),
    mapped_raw_material_id UUID NULL,
    conversion_to_base_unit DOUBLE PRECISION NULL CHECK (conversion_to_base_unit IS NULL OR conversion_to_base_unit > 0)
);

CREATE INDEX IF NOT EXISTS idx_po_items_po_id ON purchase_order_items (po_id);

-- 8. Business-Supplier Product Mappings (Memori Mapping Bahan Baku + History Ranking)
CREATE TABLE IF NOT EXISTS business_supplier_product_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL,
    outlet_id UUID NOT NULL,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    supplier_product_id UUID NOT NULL REFERENCES supplier_products(id) ON DELETE CASCADE,
    raw_material_id UUID NOT NULL,
    conversion_to_base_unit DOUBLE PRECISION NOT NULL CHECK (conversion_to_base_unit > 0),
    order_count INT NOT NULL DEFAULT 0 CHECK (order_count >= 0),
    last_ordered_at TIMESTAMPTZ NULL,
    last_unit_price DOUBLE PRECISION NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_bspm_business_outlet_product UNIQUE (business_id, outlet_id, supplier_product_id)
);

CREATE INDEX IF NOT EXISTS idx_bspm_ranking
    ON business_supplier_product_mappings (business_id, outlet_id, supplier_id, order_count DESC, last_ordered_at DESC);
