-- Tambah subdomain custom untuk halaman customer self-order QR (posgodinov-menu)
ALTER TABLE businesses
    ADD COLUMN IF NOT EXISTS menu_subdomain VARCHAR(63) NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_businesses_menu_subdomain
    ON businesses (LOWER(menu_subdomain))
    WHERE menu_subdomain IS NOT NULL AND is_deleted = FALSE;
