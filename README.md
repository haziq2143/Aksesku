# AksesKu — Peta Aksesibilitas Fasilitas Publik

Platform web responsif berbasis peta untuk membantu masyarakat—khususnya pengguna kursi roda, tunanetra, tuli/kurang dengar, serta lansia dan pendamping—mengetahui tingkat aksesibilitas fasilitas publik sebelum berkunjung.

Setiap skor dihitung dari checklist terstandar (17 kriteria A1–F2) yang dikirim kontributor dan dimoderasi admin, serta selalu disertai rincian kategori, item bermasalah, jumlah kontributor, kelengkapan data, dan tanggal pembaruan. **Skor AksesKu bukan sertifikasi resmi bangunan.**

---

## Tech Stack

- **Framework:** Next.js App Router + TypeScript
- **UI & Styling:** React + Tailwind CSS
- **Peta:** Leaflet + `react-leaflet` + OpenStreetMap
- **Database & ORM:** PostgreSQL + Prisma ORM (CUID string IDs)
- **Validasi:** Zod (server-side)
- **Autentikasi:** Auth.js (`next-auth` v5) Credentials + `bcryptjs`
- **Testing:** Vitest
- **Deployment:** Vercel + PostgreSQL terkelola

---

## Dokumentasi

- [docs/ALUR_PENGGUNAAN.md](docs/ALUR_PENGGUNAAN.md) — alur cara penggunaan aplikasi (bahan proposal)
- [docs/QNA_JURI.md](docs/QNA_JURI.md) — draf tanya jawab juri
- [docs/osm/README.md](docs/osm/README.md) — cakupan OSM 38 provinsi, provenance/batch, skala peta, dan aturan impor bertahap

---

## Instalasi Lokal

### Prasyarat
- Node.js 20+ dan npm
- PostgreSQL (lokal atau instance terkelola untuk development)

### Langkah Setup

1. **Clone repository dan pasang dependensi:**
   ```bash
   git clone <url-repo>
   cd Aksesku
   npm install
   ```

2. **Siapkan variabel lingkungan:**
   Salin `.env.example` menjadi `.env` lalu isi nilainya (jangan pernah commit `.env`):
   ```bash
   cp .env.example .env
   ```
   Untuk membuat `AUTH_SECRET` acak:
   ```bash
   npx auth secret
   ```

3. **Siapkan database PostgreSQL dan jalankan migrasi + seed:**
   ```bash
   npx prisma migrate deploy
   npm run db:seed
   ```
   `npm run db:seed` membutuhkan `SEED_ADMIN_EMAIL` dan `SEED_ADMIN_PASSWORD` di `.env` (password 8–128 karakter dan ≤ 72 byte UTF-8) untuk membuat akun admin awal; tanpa keduanya seed hanya mengisi kategori/profil/kriteria. Untuk data demo **fiktif** di database lokal saja (jangan untuk produksi/impor):
   ```bash
   npm run db:seed:demo
   ```

4. **Jalankan server development:**
   ```bash
   npm run dev
   ```
   Buka [http://localhost:3000](http://localhost:3000). Auth.js dikonfigurasi `trustHost: true` untuk proxy/Vercel sehingga login lokal tidak memerlukan variabel tambahan; jangan mengarahkan Host publik ke server tanpa reverse proxy tepercaya.

---

## Skrip npm

| Perintah | Kegunaan |
|---|---|
| `npm run dev` | Menjalankan server development Next.js |
| `npm run build` | `prisma generate && next build`; bila `prisma generate` terkena `EPERM` di Windows lokal, `npx next build` tetap memverifikasi build |
| `npm run start` | Menjalankan hasil build produksi |
| `npm run lint` | Menjalankan ESLint |
| `npm run typecheck` | Pemeriksaan tipe TypeScript (`tsc --noEmit`) |
| `npm run test` | Menjalankan unit/integration test Vitest |
| `npm run db:migrate` | Menjalankan `prisma migrate dev` untuk pengembangan skema lokal |
| `npm run db:seed` | Menjalankan seed inti idempotent (kategori, profil, kriteria, admin awal) |
| `npm run db:seed:demo` | Mengisi 10 tempat **fiktif** khusus demo lokal (bukan data terverifikasi) |
| `npm run db:import-seed -- --file <csv> [--meta <manifest>] [--apply]` | Dry-run (default) atau terapkan impor CSV lokasi terverifikasi; identitas OSM `(osmType, osmId)` idempoten, proteksi FIELD, provenance + batch tersimpan di DB |
| `npm run db:fetch-osm -- [--region jakarta-barat]` | Ambil fasilitas publik nyata dari OpenStreetMap/Overpass untuk preset pilot ke `docs/osm/<wilayah>.csv` + manifest (tidak menulis database) |
| `npm run db:fetch-osm-national -- --all` | Ambil seluruh 38 provinsi per kategori ke `docs/osm/provinces/<slug>.csv` + manifest (cache di `.cache/osm/`; tidak menulis database) |

### Impor OpenStreetMap (P1 — lokal, 38 provinsi)

Database lokal berisi **175.489 tempat unik** `APPROVED` bersumber `OSM` dari 38 provinsi (175.520 baris CSV; 31 elemen lintas batas dideduplikasi lewat identitas OSM `(osmType, osmId)`). Arsip per provinsi ada di `docs/osm/provinces/`; pilot 100 baris Jakarta Barat tetap diarsipkan di `docs/osm/jakarta-barat.csv`. Provenance (`sourceUrl`, `verifiedBy`, `verifiedAt`, `osmSnapshotAt`, `provinceSlug`) dan catatan batch (`OsmImportBatch`) tersimpan di database lewat migrasi `20261221090000_osm_identity`. Detail hasil, kategori/provinsi, performa cluster, dan batasan ada di [docs/osm/README.md](docs/osm/README.md).

```bash
# Ambil atau pakai ulang arsip nasional (tidak menulis database)
npm run db:fetch-osm-national -- --all

# Dry-run lalu terapkan satu provinsi ke database lokal
npm run db:import-seed -- --file docs/osm/provinces/dki-jakarta.csv --meta docs/osm/provinces/dki-jakarta.meta.json
npm run db:import-seed -- --file docs/osm/provinces/dki-jakarta.csv --meta docs/osm/provinces/dki-jakarta.meta.json --apply
```

Impor hanya menulis ke database lokal yang dituju, tidak membuat `PlaceScore`/`Submission` (skor kosong sampai checklist kontributor disetujui admin), dan tidak boleh dijalankan ke produksi tanpa persetujuan eksplisit. Impor ulang aman/idempoten per wilayah; jalankan satu proses pada satu waktu.

---

## Struktur Folder & Kepemilikan

| Peran | Folder / Area |
|---|---|
| **INT** | `README.md`, `.env.example`, `.github/`, `docs/`, `scripts/`, konfigurasi deploy |
| **BE** | `prisma/`, `src/server/`, `src/app/api/`, `src/actions/`, `src/lib/`, `src/config/`, `src/auth.ts`, `src/auth.config.ts`, `src/proxy.ts`, `tests/` |
| **FE** | `src/components/`, `src/app/**/page.tsx`, `src/app/**/layout.tsx`, `src/app/globals.css`, `public/` |

---

## Akun Demo

Tidak ada kredensial yang di-commit ke repositori. Akun admin awal dibuat oleh `npm run db:seed` dari `SEED_ADMIN_EMAIL` dan `SEED_ADMIN_PASSWORD` di environment lokal/Vercel; kontributor dibuat lewat `/register`. Jangan gunakan kredensial produksi atau data pribadi sungguhan di dokumentasi/chat.

- **Admin:** dibuat dari variabel seed (tidak ditampilkan)
- **Kontributor:** daftar sendiri melalui `/register`

---

## Fitur Utama
- **Peta Aksesibilitas & Smart Route Planner:** Jelajahi fasilitas publik berdasarkan 4 profil disabilitas (kursi roda, tunanetra, tuli/kurang dengar, lansia), lengkap dengan *blind spot heatmap* dan pilihan rute alternatif.
- **Checklist Terstandar & Moderasi Transparan:** 17 kriteria A1–F2, antrean moderasi admin dengan **alasan penolakan (`reviewNote`)**, dan kenaikan otomatis **Level Kepercayaan Kontributor** (`trustLevel` → Level 2 setelah 5 kontribusi disetujui).
- **Laporan Hambatan Sementara (24–72 jam):** Pelapor dapat langsung memantau laporan `PENDING` miliknya sendiri di halaman lokasi dan di `/me/submissions`; penalti skor dan tampilan publik aktif setelah diverifikasi admin.
- **AI Auto-Audit (Gemini Vision):** Analisis foto fasilitas untuk saran pengisian checklist dengan rate limit **15 permintaan/jam per pengguna** di `/api/ai/audit-photo`.
- **Halo AksesKu Voice Concierge & Live AR Scanner:** Navigasi suara universal lintas halaman dan pemindai hambatan AR berbasis browser.
- **Impact Simulator & Laporan PDF:** Simulasi kenaikan skor jika hambatan diperbaiki dan ekspor laporan PDF.

---

## Deployment

- **URL Aplikasi:** [https://aksesku.vercel.app/](https://aksesku.vercel.app/)
- **Database:** PostgreSQL terkelola (Neon / lokal) dengan `DATABASE_URL` (pooled) dan `DIRECT_URL` (unpooled untuk `prisma migrate deploy`).
- **Region Vercel:** `sin1` (Singapore, satu region dengan Neon `ap-southeast-1` via `vercel.json`).
- **Status:** fitur inti P0/P1, impor OSM nasional (38 provinsi), AI Vision (rate-limited), Voice Concierge (termasuk pintasan *"Rute dari sini ke ..."*), AR Scanner (rate-limited), Smart Route dengan titik awal GPS, bukti foto laporan hambatan (`/api/issues/[id]/photo`), catatan penolakan moderasi, progres `trustLevel` kontributor (Level 2 = bobot 2×), optimasi agregat SQL `/admin`, optimasi cache peta & pencarian, PWA manifest, dan OpenGraph image 1200×630 sudah live (28 file / 188 test Vitest).
