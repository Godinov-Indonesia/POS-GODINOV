DROP TABLE IF EXISTS menu_order_items;
DROP TABLE IF EXISTS menu_orders;
DROP TABLE IF EXISTS outlet_tables;
ALTER TABLE outlets DROP COLUMN IF EXISTS menu_pay_at_counter_enabled;
