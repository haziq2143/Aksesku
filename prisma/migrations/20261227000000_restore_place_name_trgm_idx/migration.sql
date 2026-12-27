-- Pulihkan indeks trigram untuk pencarian nama nasional. Indeks ini sempat
-- terhapus oleh migrasi 20261225154517_aksesku karena tidak direpresentasikan
-- di schema.prisma.
CREATE INDEX IF NOT EXISTS "Place_name_trgm_idx" ON "Place" USING gin ("name" gin_trgm_ops);
