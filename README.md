# DompetKu — Personal Budget Tracker

Aplikasi web pelacak anggaran pribadi yang modern, responsif, dan siap di-deploy ke **Netlify** dengan **Netlify Functions** dan **PostgreSQL** (Neon / Supabase / Aiven).

## Fitur Utama
- **Bento Grid Dashboard:** Total Saldo, Pemasukan Bulanan, Pengeluaran Bulanan, Rasio Tabungan, Grafik Donut kategori pengeluaran, dan Grafik Batang/Garis arus kas 6 bulan terakhir.
- **Manajemen Transaksi (CRUD):** Tambah, edit, hapus, filter berdasarkan bulan/kategori/tipe, serta pencarian cepat.
- **Batas Anggaran (Budgeting Limits):** Atur limit per kategori per bulan dengan *Progress Bar* dinamis (Hijau → Kuning → Merah).
- **Ekspor Laporan:** Unduh laporan PDF rapi (`jspdf` + `jspdf-autotable`), XLSX/CSV siap buka di Google Sheets, serta dukungan sinkronisasi langsung via Google Apps Script Webhook.
- **Dark / Light Mode** dengan efek *Glassmorphism* halus.

## Setup Database PostgreSQL (Neon / Supabase / Aiven)
1. Buat project PostgreSQL gratis di **Neon** (`neon.tech`), **Supabase** (`supabase.com`), atau **Aiven** (`aiven.io`).
2. Salin connection string PostgreSQL (`DATABASE_URL`).
3. Untuk database baru, jalankan `schema.sql`. Kategori bawaan dibuat saat pendaftaran.
4. Untuk database lama, cadangkan data terlebih dahulu. Buat tabel `users` dengan pernyataan pertama di `schema.sql`, buat akun pemilik secara manual dengan hash bcrypt, lalu ganti email pemilik di `migration-multi-user.sql` dan jalankan migrasi. Setelah itu pengguna dapat mendaftar melalui aplikasi.
5. Untuk menjadikan akun sebagai admin, jalankan `UPDATE users SET role = 'admin' WHERE email = 'email-admin@example.com';` melalui SQL editor tepercaya. Registrasi selalu membuat role user.

## Setup Environment Variables di Netlify
1. Push repositori ini ke GitHub.
2. Import project di **Netlify** (Build command: `npm run build`, Publish directory: `dist`).
3. Masuk ke **Site configuration → Environment variables**, lalu tambahkan:
   - `DATABASE_URL` = connection string PostgreSQL Anda.
   - `JWT_SECRET` = rahasia acak unik minimal 32 karakter.
   - `DATABASE_SSL` = `true` (default).
   - `GOOGLE_SHEETS_WEBHOOK_URL` = *(opsional)* URL Web App Google Apps Script.
4. Trigger **Deploy site**.

## Menjalankan Secara Lokal
```bash
npm install
# Vite saja hanya menyajikan frontend; autentikasi memerlukan Netlify Functions
npm run dev

# Atau jalankan penuh bersama Netlify Functions (butuh netlify-cli & .env)
cp .env.example .env
npx netlify dev
```
