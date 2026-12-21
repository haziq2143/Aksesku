# Panduan Deployment — AksesKu (Vercel + PostgreSQL)

Dokumen ini adalah runbook deploy produksi. **Status per 21 Desember 2026: belum ada push ke GitHub, belum ada deploy Vercel, dan database produksi belum disentuh.** Implementasi sudah diverifikasi secara lokal (unit test, typecheck, lint, build, PostgreSQL lokal + migrasi, serta HTTP/Auth.js dengan data sementara yang dibersihkan); uji browser/SR/zoom/320px dan smoke test produksi belum dilakukan. Jangan jalankan langkah push/deploy tanpa persetujuan eksplisit pemilik proyek.

---

## 1. Variabel Lingkungan (Environment Variables)

Atur di **Vercel Project Settings → Environment Variables** (Production dan Preview sesuai kebutuhan). **Jangan pernah menyalin nilai rahasia ke repository, dokumen, atau chat.**

| Variabel | Wajib | Keterangan |
|---|---|---|
| `DATABASE_URL` | Ya | Connection string PostgreSQL untuk runtime (gunakan pooled connection untuk serverless). |
| `DIRECT_URL` | Opsional* | Catatan: `prisma/schema.prisma` saat ini hanya membaca `DATABASE_URL`. Jika provider memerlukan koneksi langsung untuk migrasi, tambahkan `directUrl = env("DIRECT_URL")` pada schema terlebih dahulu atau jalankan migrasi dengan `DATABASE_URL` langsung. |
| `AUTH_SECRET` | Ya | Kunci acak minimal 32 byte untuk Auth.js. **Wajib berbeda antara lokal dan produksi.** |
| `AUTH_URL` | Produksi (disarankan) | URL kanonis aplikasi produksi, mis. `https://<domain-produksi>`. `src/auth.config.ts` juga menyetel `trustHost: true` untuk Vercel/reverse proxy, sehingga local `next start` tidak gagal `UntrustedHost`. |
| `SEED_ADMIN_EMAIL` | Saat seed | Email akun admin awal untuk `npm run db:seed` (jangan pakai data pribadi sensitif). |
| `SEED_ADMIN_PASSWORD` | Saat seed | Password kuat untuk akun admin awal; divalidasi sama dengan registrasi: 8–128 karakter dan **≤ 72 byte UTF-8** (gunakan ASCII/lebih pendek agar tidak ditolak bcrypt). |

`prisma/seed.ts` memvalidasi kredensial admin dengan `registerUserSchema`; bila kedua variabel seed tersedia akun di-upsert idempotent berdasarkan email, bila tidak tersedia seed admin dilewati. Ganti password admin awal setelah login pertama. Jangan menjalankan `npm run db:seed:demo` terhadap produksi.

---

## 2. Persiapan Rilis (sebelum push)

1. Pastikan `docs/seed-locations.csv` berisi 15–20 lokasi yang benar-benar terverifikasi tim (lihat §4). Jangan mengarang koordinat/alamat atau memakai `prisma/seed-demo-places.ts` (10 tempat fiktif) sebagai data produksi.
2. Jalankan verifikasi lokal:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npx next build
   ```
   Catatan Windows: `npm run build` menjalankan `prisma generate && next build`; bila `prisma generate` terkena `EPERM` karena file DLL query engine sedang dikunci proses lain, tutup proses tersebut atau jalankan `npx next build` untuk verifikasi build.
3. Lengkapi checklist `docs/E2E_CHECKLIST.md` dan `docs/A11Y_CHECKLIST.md`; item yang belum diuji jangan ditandai lulus. Per 21 Desember 2026, verifikasi lokal yang sudah lulus: unit/integration test Vitest, typecheck, lint, `npx next build`, migrasi + indeks parsial di PostgreSQL lokal, uji transaksi/race langsung ke DB lokal (data sementara dibersihkan), dan HTTP/Auth.js lokal (registrasi, login benar/salah, RBAC, logout, header keamanan). Yang belum: uji browser/manual, screen reader, axe/kontras, zoom 200%, 320px, impor berisi data nyata, dan seluruh lingkungan produksi.
4. Minta persetujuan eksplisit untuk push/PR sebelum menjalankan langkah §3.

---

## 3. Deploy ke Vercel

1. Push repository (branch kerja → PR → `main`) **setelah disetujui**.
2. Hubungkan repository ke proyek Vercel (Framework Preset: **Next.js**).
3. Isi Environment Variables §1 untuk Production (dan Preview bila dipakai).
4. Build command default: `npm run build` (`prisma generate && next build`). Tidak perlu `prisma migrate` di build runtime.
5. Deploy. Periksa log build: pastikan `prisma generate` dan `next build` lulus tanpa peringatan `middleware` (proyek memakai `src/proxy.ts`).
6. Buka domain produksi dan lanjut ke §4–§5.

---

## 4. Database Produksi: Migrasi, Seed, dan Impor Lokasi Terverifikasi

Jalankan dari mesin yang memiliki akses jaringan ke database produksi dengan `DATABASE_URL` produksi di environment shell lokal (jangan ditempel ke chat/commit). **Jangan pernah menjalankan `prisma migrate dev`, `prisma migrate reset`, atau `db:seed:demo` terhadap produksi.**

1. **Migrasi** (jangan destruktif; saat ini ada migrasi `20261218035632_init` dan `20261221050000_submission_active_unique` untuk partial unique index FR-09):
   ```bash
   npx prisma migrate deploy
   ```
   Verifikasi indeks `Submission_userId_placeId_active_key` ada pada tabel `Submission` (query `pg_indexes`). Bila database lama memiliki lebih dari satu submission aktif untuk `(userId, placeId)` yang sama, migrasi akan menolak membuat indeks — selesaikan data duplikat tersebut manual sebelum deploy.
2. **Seed inti** (kategori, 4 profil, 17 kriteria, bobot profil, admin awal — idempotent):
   ```bash
   npm run db:seed
   ```
3. **Siapkan `docs/seed-locations.csv`** (15–20 lokasi terverifikasi; file saat ini hanya berisi header):
   ```csv
   name,category_slug,address,latitude,longitude,source,source_url,verified_by,verified_at
   ```
   Aturan validasi:
   - `name` 2–120 karakter, bukan data contoh/placeholder.
   - `category_slug` salah satu slug seed aktif: `rumah-sakit`, `stasiun`, `kampus`, `kantor-layanan`, `perpustakaan`, `taman`, `pusat-belanja`, `tempat-ibadah`.
   - `address` opsional (maks. 240 karakter); latitude −90..90; longitude −180..180.
   - `source`: `seed`, `osm`, atau `field`.
   - `source_url` wajib URL http(s) yang dapat ditelusuri (bukan `example.com`/localhost).
   - `verified_by` (2–100 karakter) dan `verified_at` (`YYYY-MM-DD`, bukan tanggal masa depan) wajib diisi tim yang memverifikasi.
   - Tidak boleh ada duplikat `name` + `category_slug` di CSV.
4. **Dry-run validasi** (default, tidak menulis apa pun):
   ```bash
   npm run db:import-seed -- --file docs/seed-locations.csv
   ```
   Perbaiki semua error sampai lulus. Script memberi peringatan bila jumlah baris valid < 15.
5. **Terapkan impor**:
   ```bash
   npm run db:import-seed -- --file docs/seed-locations.csv --apply
   ```
   - Baris baru dibuat `APPROVED` dengan `source` dari CSV dan **tanpa** `PlaceScore`/submission.
   - Pencocokan dengan data lama memakai `name` + `category_slug`. Jika ditemukan **lebih dari satu** kecocokan, impor dibatalkan seluruhnya.
   - Sumber berbeda (mis. CSV `SEED`/`OSM` vs data `FIELD`) membatalkan seluruh impor.
   - Data `FIELD` milik pengguna **tidak pernah ditimpa**, termasuk bila CSV ber-source `field`: hanya boleh identik (dihitung `unchanged`); jika berbeda impor dibatalkan. Data non-`FIELD` dengan sumber sama boleh diperbarui alamat/koordinatnya.
   - Seluruh penulisan berjalan dalam satu transaksi; konflik di baris mana pun = rollback total. Jalankan sebagai satu proses tunggal, bukan paralel.
   - Script **tidak** membuat `Submission`, `SubmissionAnswer`, atau `PlaceScore`. Lokasi tanpa checklist tampil sebagai "Data belum tersedia" sampai ada kontribusi `APPROVED`. Jangan mengisi skor secara manual.
   - **Batasan provenance:** `source_url`, `verified_by`, dan `verified_at` divalidasi ketat dan diarsipkan di CSV, tetapi skema `Place` belum memiliki kolom untuk menyimpannya sehingga nilai tersebut **tidak ditulis ke database**. Jangan mengklaim database menyimpan provenance sampai kolomnya ditambahkan; skrip hanya mencetak ringkasan tanpa menyalin nilai sensitif.
   - Catatan: skema belum memiliki unique constraint `(name, categoryId)`; pencocokan memakai `findMany` dengan batas 2 kandidat untuk mendeteksi duplikat.

---

## 5. Smoke Test Live Produksi

Jalankan manual setelah deploy dan impor:

- Buka `/` (landing) dan `/map`; pastikan peta memuat tile OSM dengan atribusi, daftar alternatif teks tampil, dan filter 4 profil mengubah skor/marker.
- Buka `/places/[id]` dari marker/daftar; cek skor, katerangan kontributor/kelengkapan/tanggal, dan status "Data belum tersedia" untuk lokasi tanpa checklist.
- Registrasi kontributor baru → login → `/places/new` (ajukan lokasi) → kirim checklist di `/places/[id]/contribute` → status `PENDING`, skor belum berubah.
- Login admin → `/admin` → setujui kontribusi → pastikan skor di `/map` dan `/places/[id]` berubah; tolak kontribusi → skor tidak memasukkan kontribusi tersebut.
- Uji revisi: kirim checklist kedua untuk lokasi yang sudah punya kontribusi `APPROVED`; pastikan skor langsung tidak lagi memakai kontribusi lama sebelum moderasi.
- Pastikan tamu dialihkan dari `/places/new`/`/admin` ke login, dan kontributor non-admin mendapat 403 di `/admin`.
- Periksa header respons (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS dari Vercel) dan tidak ada `X-Powered-By`.
- Uji tampilan ponsel 360px/320px dan keyboard-only sesuai `docs/A11Y_CHECKLIST.md`.

---

## 6. Rollback Dasar

- **Kode di Vercel:** buka *Deployments* → pilih deployment stabil sebelumnya → **Promote to Production**.
- **Database:** hindari migrasi destruktif menjelang freeze. Jika migrasi bermasalah, buat migrasi korektif atau pulihkan snapshot dari provider PostgreSQL terkelola. Impor lokasi dapat diulang dengan aman selama sumber data sama; konflik sumber akan dibatalkan tanpa menulis sebagian.
