-- Jalankan setelah membuat dan mendaftarkan akun pemilik data lama.
-- Ganti email berikut dengan email akun pemilik sebelum menjalankan skrip.
BEGIN;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM users WHERE email = 'GANTI_EMAIL_PEMILIK') THEN RAISE EXCEPTION 'Daftarkan akun dan ubah email pemilik terlebih dahulu'; END IF; END $$;
ALTER TABLE categories ADD COLUMN user_id UUID REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE transactions ADD COLUMN user_id UUID REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE budgets ADD COLUMN user_id UUID REFERENCES users(id) ON DELETE CASCADE;
UPDATE categories SET user_id = (SELECT id FROM users WHERE email = 'GANTI_EMAIL_PEMILIK') WHERE user_id IS NULL;
UPDATE transactions SET user_id = (SELECT id FROM users WHERE email = 'GANTI_EMAIL_PEMILIK') WHERE user_id IS NULL;
UPDATE budgets SET user_id = (SELECT id FROM users WHERE email = 'GANTI_EMAIL_PEMILIK') WHERE user_id IS NULL;
ALTER TABLE categories ALTER COLUMN user_id SET NOT NULL, DROP CONSTRAINT uq_category_name_type, ADD UNIQUE(user_id,name,type), ADD UNIQUE(user_id,id);
ALTER TABLE transactions ALTER COLUMN user_id SET NOT NULL, ADD FOREIGN KEY(user_id,category_id) REFERENCES categories(user_id,id);
ALTER TABLE budgets ALTER COLUMN user_id SET NOT NULL, ADD FOREIGN KEY(user_id,category_id) REFERENCES categories(user_id,id) ON DELETE CASCADE;
COMMIT;
