# Panduan Deployment — AksesKu (Vercel + PostgreSQL)

Dokumen ini adalah runbook deploy produksi. **Status per 21 Desember 2026: belum ada merge ke `main`, belum ada deploy Vercel, dan database produksi belum disentuh.** Implementasi P0, perbaikan H7/H8, dan impor OpenStreetMap nasional 38 provinsi (175.489 `Place` unik di database lokal dari 175.520 baris CSV; 31 elemen lintas batas dideduplikasi lewat identitas OSM) sudah diverifikasi secara lokal: unit/integration test (17 file/122 test), typecheck, lint, `npx next build`, PostgreSQL lokal + 3 migrasi, HTTP API build produksi, serta impor OSM nyata tanpa skor/submission. Uji browser/SR/axe/zoom 200%/320px, verifikasi visual data OSM, impor ke produksi, dan smoke test produksi belum dilakukan. Perubahan P1 masih belum di-commit/di-push. Jangan menjalankan langkah push/merge/deploy atau menyentuh database produksi tanpa persetujuan eksplisit pemilik proyek.

---

## 1. Variabel Lingkungan (Environment Variables)

Atur di **Vercel Project Settings → Environment Variables** (Production dan Preview sesuai kebutuhan). **Jangan pernah menyalin nilai rahasia ke repository, dokumen, atau chat.**

| Variabel | Wajib | Keterangan |
|---|---|---|
| `DATABASE_URL` | Ya | Connection string PostgreSQL untuk runtime. Untuk Neon/serverless, pakai pooled connection (host berakhiran `-pooler`) dan tambahkan `?pgbouncer=true` (mis. `...?sslmode=require&pgbouncer=true`). |
| `DIRECT_URL` | Ya | Connection string langsung tanpa pooler untuk `prisma migrate`. `prisma/schema.prisma` sudah memakai `directUrl = env("DIRECT_URL")`. Untuk Neon, nilainya sama dengan `DATABASE_URL_UNPOOLED` (host tanpa `-pooler`); untuk PostgreSQL lokal, samakan dengan `DATABASE_URL`. |
| `AUTH_SECRET` | Ya | Kunci acak minimal 32 byte untuk Auth.js. **Wajib berbeda antara lokal dan produksi.** |
| `AUTH_URL` | Produksi (disarankan) | URL kanonis aplikasi produksi, mis. `https://<domain-produksi>`. `src/auth.config.ts` juga menyetel `trustHost: true` untuk Vercel/reverse proxy, sehingga local `next start` tidak gagal `UntrustedHost`. |
| `SEED_ADMIN_EMAIL` | Saat seed | Email akun admin awal untuk `npm run db:seed` (jangan pakai data pribadi sensitif). |
| `SEED_ADMIN_PASSWORD` | Saat seed | Password kuat untuk akun admin awal; divalidasi sama dengan registrasi: 8–128 karakter dan **≤ 72 byte UTF-8** (gunakan ASCII/lebih pendek agar tidak ditolak bcrypt). |

`prisma/seed.ts` memvalidasi kredensial admin dengan `registerUserSchema`; bila kedua variabel seed tersedia akun di-upsert idempotent berdasarkan email, bila tidak tersedia seed admin dilewati. Ganti password admin awal setelah login pertama. Jangan menjalankan `npm run db:seed:demo` terhadap produksi.

Untuk **Neon**: ambil `DATABASE_URL` (pooled) dan `DATABASE_URL_UNPOOLED` (direct) dari dashboard Neon atau `neon env pull`; isi `DIRECT_URL` dengan nilai `DATABASE_URL_UNPOOLED`, lalu tambahkan `&pgbouncer=true` pada `DATABASE_URL`. `npx prisma migrate deploy` otomatis memakai `DIRECT_URL`. Script bulk seperti `db:import-seed` sebaiknya dijalankan dengan `DATABASE_URL` diarahkan sementara ke string direct/unpooled karena `PrismaClient` runtime membaca `DATABASE_URL`, bukan `directUrl`.

---

## 2. Persiapan Rilis (sebelum push)

1. Pastikan data lokasi siap: untuk batch OpenStreetMap gunakan arsip `docs/osm/provinces/<slug>.csv` + `<slug>.meta.json` hasil `npm run db:fetch-osm-national` (38 provinsi; lihat `docs/osm/README.md`); arsip pilot `docs/osm/jakarta-barat.csv` tetap tersedia. Untuk impor manual pastikan `docs/seed-locations.csv` berisi 15–20 lokasi yang benar-benar terverifikasi tim. Jangan mengarang koordinat/alamat atau memakai `prisma/seed-demo-places.ts` (10 tempat fiktif) sebagai data produksi.
2. Jalankan verifikasi lokal:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npx next build
   ```
   Catatan Windows: `npm run build` menjalankan `prisma generate && next build`; bila `prisma generate` terkena `EPERM` karena file DLL query engine sedang dikunci proses lain, tutup proses tersebut atau jalankan `npx next build` untuk verifikasi build.
3. Lengkapi checklist `docs/E2E_CHECKLIST.md` dan `docs/A11Y_CHECKLIST.md`; item yang belum diuji jangan ditandai lulus. Per 21 Desember 2026, verifikasi lokal yang sudah lulus: 17 file/122 test Vitest, typecheck, lint, `npx next build`, 3 migrasi + indeks parsial/OSM/trigram di PostgreSQL lokal, uji transaksi/race langsung ke DB lokal, HTTP API/build produksi (`next start`), dan impor OSM 38 provinsi (175.489 `Place` unik `APPROVED`/`OSM`, tanpa `PlaceScore`/`Submission`, baseline akun lokal tetap 2 user). Yang belum: uji browser/manual, screen reader, axe/kontras, zoom 200%, 320px, verifikasi visual data impor OSM, impor ke database produksi, dan seluruh lingkungan produksi.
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

Jalankan dari mesin yang memiliki akses jaringan ke database produksi dengan `DATABASE_URL` produksi di environment shell lokal (jangan ditempel ke chat/commit). **Jangan pernah menjalankan `prisma migrate dev`, `prisma migrate reset`, `db:seed:demo`, atau menulis impor OSM ke produksi tanpa persetujuan eksplisit.** Per 21 Desember 2026 database produksi belum disentuh; seluruh pengambilan dan impor OSM 38 provinsi hanya dilakukan ke PostgreSQL lokal.

1. **Migrasi** (3 migrasi: `20261218035632_init`, `20261221050000_submission_active_unique` untuk partial unique index FR-09, dan `20261221090000_osm_identity` untuk identitas/provenance OSM, `OsmImportBatch`, index cluster, dan trigram nama):
   ```bash
   npx prisma migrate deploy
   ```
   Verifikasi di `pg_indexes`/`information_schema`: `Submission_userId_placeId_active_key`, `Place_osmType_osmId_key`, `Place_name_trgm_idx`, dan tabel `OsmImportBatch`. Bila database lama memiliki lebih dari satu submission aktif untuk `(userId, placeId)` yang sama, migrasi akan menolak membuat indeks — selesaikan data duplikat tersebut manual sebelum deploy. Migrasi OSM menjalankan `CREATE EXTENSION IF NOT EXISTS pg_trgm` (butuh izin ekstensi; di Neon role pemilik database dapat menjalankannya langsung, bila role migrasi tidak diizinkan minta admin DB memasang ekstensi lebih dulu) dan membuat index; ini belum diuji di PostgreSQL terkelola produksi. Jalankan saat trafik rendah karena pembuatan index menahan penulisan tabel `Place`.
2. **Seed inti** (kategori, 4 profil, 17 kriteria, bobot profil, admin awal — idempotent):
   ```bash
   npm run db:seed
   ```
3. **Impor batch OpenStreetMap (P1, opsional):**
   Arsip 38 provinsi tersedia di `docs/osm/provinces/<slug>.csv` + `<slug>.meta.json` (total 175.520 baris CSV; 232.925 elemen OSM mentah; snapshot per provinsi/kategori `2026-12-21T08:46:21Z`–`08:54:19Z`). Bila perlu mengambil ulang (tidak menulis database; cache mentah di `.cache/osm/`):
   ```bash
   npm run db:fetch-osm-national -- --all
   # atau sebagian: npm run db:fetch-osm-national -- --province dki-jakarta,jawa-barat
   ```
   Impor ke database (dry-run dulu, lalu `--apply` per provinsi, satu per satu, jangan paralel):
   ```bash
   npm run db:import-seed -- --file docs/osm/provinces/dki-jakarta.csv --meta docs/osm/provinces/dki-jakarta.meta.json
   npm run db:import-seed -- --file docs/osm/provinces/dki-jakarta.csv --meta docs/osm/provinces/dki-jakarta.meta.json --apply
   ```
   Di database lokal, 38 CSV menghasilkan **175.489 `Place` unik** (`APPROVED`, `source=OSM`) karena 31 elemen OSM lintas batas provinsi dideduplikasi lewat unique `(osmType, osmId)`; `provinceSlug` mengikuti provinsi yang terakhir diimpor untuk elemen tersebut. Provenance (`sourceUrl`, `verifiedBy`, `verifiedAt`, `osmSnapshotAt`, `provinceSlug`) tersimpan di kolom `Place`, dan `--meta` mencatat `OsmImportBatch` (39 catatan: pilot + 38 provinsi). Pilot 100 baris `docs/osm/jakarta-barat.csv` (snapshot `2026-12-21T07:42:01Z`) tetap diarsipkan; 100 barisnya sudah di-backfill identitas OSM dan tercakup di batch `dki-jakarta`. Detail metode, hasil per kategori/provinsi, dan batasan ada di `docs/osm/README.md`. Jangan memakai data demo/fiktif untuk menggantikan data OSM ini.
4. **Siapkan CSV impor manual `docs/seed-locations.csv`** (15–20 lokasi terverifikasi; file saat ini hanya berisi header):
   ```csv
   name,category_slug,address,latitude,longitude,source,source_url,verified_by,verified_at
   ```
   Aturan validasi:
   - `name` 2–120 karakter, bukan data contoh/placeholder.
   - `category_slug` salah satu slug seed aktif: `rumah-sakit`, `stasiun`, `kampus`, `kantor-layanan`, `perpustakaan`, `taman`, `pusat-belanja`, `tempat-ibadah`.
   - `address` opsional (maks. 240 karakter); latitude −90..90; longitude −180..180.
   - `source`: `seed`, `osm`, atau `field`.
   - `source_url` wajib URL http(s) yang dapat ditelusuri (bukan `example.com`/localhost). Untuk `source=osm`, URL wajib menunjuk elemen OpenStreetMap `https://www.openstreetmap.org/<node|way|relation>/<id>`; identitas `(osmType, osmId)` diambil dari URL ini.
   - `verified_by` (2–100 karakter) dan `verified_at` (`YYYY-MM-DD`, bukan tanggal masa depan) wajib diisi. Untuk baris hasil `db:fetch-osm`, keduanya adalah provenance OpenStreetMap dan tanggal snapshot OSM (lihat item 3), bukan klaim kunjungan lapangan.
   - Duplikat di dalam CSV ditolak: elemen OSM yang sama (`osmType/osmId`) untuk baris `osm`, atau pasangan `name` + `category_slug` untuk baris non-OSM. Nama sama dengan elemen OSM berbeda atau kategori berbeda diperbolehkan.
5. **Dry-run validasi** (default, tidak menulis apa pun). Contoh untuk batch OSM; ganti path dengan `docs/seed-locations.csv` untuk impor manual:
   ```bash
   npm run db:import-seed -- --file docs/osm/provinces/dki-jakarta.csv --meta docs/osm/provinces/dki-jakarta.meta.json
   ```
   Perbaiki semua error sampai lulus. Script memberi peringatan bila jumlah baris valid < 15. 38 arsip provinsi sudah tervalidasi saat impor lokal (total 175.520 baris CSV; 175.489 `Place` unik).
6. **Terapkan impor** (contoh batch OSM; ganti path untuk impor manual):
   ```bash
   npm run db:import-seed -- --file docs/osm/provinces/dki-jakarta.csv --meta docs/osm/provinces/dki-jakarta.meta.json --apply
   ```
   - Baris baru dibuat `APPROVED` dengan `source` dari CSV, kolom provenance terisi, dan **tanpa** `PlaceScore`/submission.
   - Baris OSM dicocokkan berdasarkan identitas unik `(osmType, osmId)`; impor ulang memperbarui baris yang sama tanpa duplikasi. Baris OSM lama tanpa identitas dicocokkan sekali dengan `name` + `category_slug` + koordinat (toleransi `1e-5`) bila ada tepat satu kandidat, lalu diisi identitasnya.
   - Baris non-OSM dicocokkan dengan `name` + `category_slug`. Jika ditemukan **lebih dari satu** kecocokan, impor dibatalkan sebelum penulisan.
   - Sumber berbeda (mis. CSV `SEED`/`OSM` vs data `FIELD`) membatalkan seluruh impor sebelum penulisan.
   - Data `FIELD` milik pengguna **tidak pernah ditimpa**, termasuk bila CSV ber-source `field`: hanya boleh identik (dihitung `unchanged`); jika berbeda impor dibatalkan. Data non-`FIELD` dengan sumber sama boleh diperbarui alamat/koordinat/provenance-nya.
   - Semua validasi dan konflik baris diperiksa sebelum penulisan dimulai. Penulisan dilakukan per batch (update 25 paralel; `createMany` chunk 1000 dengan `skipDuplicates`), bukan satu transaksi raksasa; bila proses terputus/error di tengah penulisan, perbaiki penyebabnya lalu jalankan ulang perintah yang sama (idempoten) untuk menuntaskan. Jalankan sebagai satu proses tunggal, bukan paralel.
   - Script **tidak** membuat `Submission`, `SubmissionAnswer`, atau `PlaceScore`. Lokasi tanpa checklist tampil sebagai "Data belum tersedia" sampai ada kontribusi `APPROVED`. Jangan mengisi skor secara manual.
   - **Provenance di database:** `sourceUrl`, `verifiedBy`, `verifiedAt`, `osmSnapshotAt`, dan `provinceSlug` disimpan di `Place`; arsip CSV + manifest tetap dipertahankan. `OsmImportBatch` mencatat ringkasan per wilayah/snapshot saat `--meta` diberikan (tanpa `--meta`, batch tidak dicatat). `verifiedBy`/`verifiedAt` adalah provenance sumber, bukan klaim kunjungan lapangan atau verifikasi admin.
   - Skema memiliki unique `(osmType, osmId)` untuk elemen OSM, tetapi belum memiliki unique constraint `(name, categoryId)` untuk baris non-OSM; pencocokan non-OSM memakai `findMany` dengan batas 2 kandidat. `Place_name_trgm_idx` (GIN trigram) dipakai pencarian nama nasional.

---

## 5. Smoke Test Live Produksi

Jalankan manual setelah deploy dan impor:

- Buka `/` (landing) dan `/map`; pastikan peta memuat tile OSM dengan atribusi, daftar alternatif teks tampil, dan filter 4 profil mengubah skor/marker.
- Di `/map`, pastikan tampilan awal mencakup Indonesia; zoom jauh menampilkan cluster bernomor dan klik cluster memperbesar; zoom dekat (≥12) menampilkan marker individual dengan batas `limit` dan pemberitahuan bila terpotong. Cari mis. `masjid` dan pastikan hasil nasional lintas pulau muncul, daftar bisa dimuat bertahap ("Muat lebih banyak"), dan peta menyesuaikan hasil.
- Buka `/places/[id]` dari marker/daftar; cek skor, keterangan kontributor/kelengkapan/tanggal, label "Sumber data" (OpenStreetMap (impor OSM) / Data contoh (seed) / Kontribusi lapangan), dan status "Data belum tersedia" untuk lokasi tanpa checklist.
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
