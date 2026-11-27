-- Tambah pelacakan penyelesaian onboarding/tour produk pada tabel businesses (landlord DB)
ALTER TABLE businesses
    ADD COLUMN IF NOT EXISTS tour_completed_at TIMESTAMP WITH TIME ZONE NULL;
