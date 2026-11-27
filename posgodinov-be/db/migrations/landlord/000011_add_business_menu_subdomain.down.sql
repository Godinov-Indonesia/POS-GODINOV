DROP INDEX IF EXISTS uq_businesses_menu_subdomain;
ALTER TABLE businesses DROP COLUMN IF EXISTS menu_subdomain;
