# AksesKu — Peta Aksesibilitas Fasilitas Publik

Platform web responsif berbasis peta untuk membantu masyarakat—khususnya pengguna kursi roda, tunanetra, tuli/kurang dengar, serta lansia dan pendamping—mengetahui tingkat aksesibilitas fasilitas publik sebelum berkunjung.

Setiap skor dihitung dari checklist terstandar (17 kriteria A1–F2) yang dikirim kontributor dan dimoderasi admin, disertai rincian skor & kelengkapan per kategori A–F, daftar hambatan, jumlah kontributor, kelengkapan total, tanggal pembaruan, serta panduan **Mode Suara bawaan web** (Bahasa Indonesia). **Skor AksesKu bukan sertifikasi resmi bangunan.**

---

## Fitur Utama (MVP P0)

- **Landing Page Interaktif (`/`):** pengenalan produk + pratinjau peta langsung lintas 4 profil kebutuhan.
- **Peta Interaktif 4-Zona (`/map`):** Leaflet + OpenStreetMap, pin SVG geometris berbeda per tingkat skor (WCAG 2.1 AA, ramah buta warna), filter 4 profil (`Kursi roda`, `Tunanetra`, `Tuli`, `Lansia`), pencarian cepat (`/`), filter kategori, inspector mengambang, *bottom sheet* ponsel, dan alternatif daftar teks 100% setara peta.
- **Detail Fasilitas (`/places/[id]`):** skor profil aktif, perbandingan 4 profil, batang kategori A–F lengkap dengan jumlah item terjawab `(answered/total)`, daftar *Yang perlu diperhatikan*, lencana `Data terbatas` / `Data belum tersedia`, tombol **Bacakan rincian (suara)**, dan tautan aman **Buka arah di Google Maps**.
- **Kontribusi & Pengajuan Lokasi (`/places/[id]/contribute`, `/places/new`, `/me/submissions`):** form checklist 17 kriteria (~3 menit) dengan panduan `Ya/Sebagian/Tidak/Tidak tahu`, FR-09 (1 kontributor = 1 kontribusi aktif per lokasi tanpa skor yatim), pengajuan lokasi baru dengan klik peta & tombol GPS, serta rate limiting berbasis PostgreSQL.
- **Moderasi Admin (`/admin`):** antrean kontribusi & pengajuan lokasi `PENDING`, perbandingan jawaban vs konsensus saat ini, deteksi indikasi lokasi duplikat (`< 100 m`), konfirmasi tolak, dan perhitungan ulang skor atomik dalam 1 transaksi Prisma.
- **Mode Suara Bawaan Web (`Alt + S`):** panduan suara Bahasa Indonesia (`Web Speech API`) opt-in di seluruh halaman + tombol *Bacakan ringkasan/rincian*.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router) + TypeScript (`src/`)
- **UI & Styling:** React 19 + Tailwind CSS v4 (Atkinson Hyperlegible + Bricolage Grotesque)
- **Peta:** Leaflet + `react-leaflet` + OpenStreetMap
- **Database & ORM:** PostgreSQL + Prisma 6 (ID CUID string)
- **Validasi:** Zod (server-side)
- **Autentikasi:** Auth.js (`next-auth` v5) Credentials + `bcryptjs`
- **Testing:** Vitest (47 unit tests)
- **Deployment:** Vercel + PostgreSQL terkelola

---

## Instalasi Lokal

### Prasyarat
- Node.js 20+ (disarankan 22/24) dan npm
- PostgreSQL (lokal atau instance cloud seperti Neon / Supabase)

### Langkah Setup

1. **Clone repository & pasang dependensi:**
   ```bash
   git clone https://github.com/haziq2143/Aksesku.git
   cd Aksesku
   npm install
   ```

2. **Siapkan variabel lingkungan:**
   Salin `.env.example` menjadi `.env` lalu isi nilainya (**jangan pernah commit `.env`**):
   ```bash
   cp .env.example .env
   ```
   Untuk membuat `AUTH_SECRET` acak:
   ```bash
   npx auth secret
   ```

3. **Jalankan migrasi & seed inti (kategori, 4 profil, 17 kriteria, 68 bobot, akun admin):**
   ```bash
   npm run db:migrate
   npm run db:seed
   ```

4. **Isi data lokasi awal** *(pilih salah satu)*:
   - Lokasi contoh fiktif untuk uji lokal:
     ```bash
     npm run db:seed:demo
     ```
   - Lokasi nyata terverifikasi tim dari `docs/seed-locations.csv`:
     ```bash
     npm run data:validate
     npm run data:import
     ```

5. **Jalankan server development:**
   ```bash
   npm run dev
   ```
   Buka [http://localhost:3000](http://localhost:3000).

---

## Skrip npm

| Perintah | Kegunaan |
|---|---|
| `npm run dev` | Menjalankan server development Next.js |
| `npm run build` | Generate Prisma Client + build produksi Next.js |
| `npm run start` | Menjalankan hasil build produksi |
| `npm run lint` | Menjalankan ESLint |
| `npm run typecheck` | Pemeriksaan tipe TypeScript (`tsc --noEmit`) |
| `npm run test` | Menjalankan seluruh unit test Vitest |
| `npm run db:migrate` | Menjalankan `prisma migrate dev` (lokal) |
| `npm run db:seed` | Menjalankan seed inti idempotent (master data + admin) |
| `npm run db:seed:demo` | Menjalankan `DemoPlaceSeeder` (10 lokasi fiktif lokal) |
| `npm run data:validate` | Memvalidasi `docs/seed-locations.csv` sebelum impor |
| `npm run data:import` | Mengimpor lokasi nyata terverifikasi dari `docs/seed-locations.csv` |

---

## Dokumentasi Proyek (`docs/`)

- [docs/CONTEXT.md](docs/CONTEXT.md) — konteks produk, aturan wajib, dan kepemilikan folder
- [docs/CONTRACT.md](docs/CONTRACT.md) — sumber kebenaran enum, API JSON, Server Actions, dan aturan bisnis
- [docs/DESIGN.md](docs/DESIGN.md) — sistem desain WCAG AA, tipografi, wireframe, dan microcopy
- [docs/PRD.md](docs/PRD.md) — Product Requirements Document v2
- [docs/WORKFLOW.md](docs/WORKFLOW.md) — workflow Git/PR & rencana kerja 10 hari
- [docs/SCORING.md](docs/SCORING.md) — penjelasan lengkap rumus skor, bobot, dan contoh hitung tangan
- [docs/E2E_CHECKLIST.md](docs/E2E_CHECKLIST.md) — panduan pengujian end-to-end manual
- [docs/A11Y_CHECKLIST.md](docs/A11Y_CHECKLIST.md) — checklist aksesibilitas WCAG 2.1 AA & responsif
- [docs/QNA_JURI.md](docs/QNA_JURI.md) — ringkasan jawaban teknis untuk sesi juri
- [docs/BACKLOG.md](docs/BACKLOG.md) — rencana fitur P1 & P2 pasca-MVP
- [docs/DEPLOY.md](docs/DEPLOY.md) — panduan deployment Vercel + PostgreSQL terkelola

---

## Tim & Kepemilikan Area

| Peran | Anggota | Area Kepemilikan |
|---|---|---|
| **Backend / Data (BE)** | *(isi nama anggota)* | `prisma/`, `src/server/`, `src/app/api/`, `src/actions/`, `src/lib/`, `src/config/`, `src/auth.ts`, `src/middleware.ts`, `tests/` |
| **Frontend (FE)** | *(isi nama anggota)* | `src/components/`, `src/app/**/page.tsx`, `src/app/**/layout.tsx`, `src/app/globals.css`, `public/` |
| **Integrator / QA (INT)** | *(isi nama anggota)* | `docs/`, `scripts/`, `README.md`, `.env.example`, `.github/`, konfigurasi deploy |

---

## Akun Demo & Deployment

*(Isi setelah deployment produksi Vercel aktif — jangan pernah mencantumkan password produksi asli atau data pribadi sensitif di repository.)*

- **URL Live Demo:** *(akan diisi setelah deploy produksi)*
- **Akun Admin Demo:** dikonfigurasi melalui environment variables `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` (panduan lengkap di [docs/DEPLOY.md](docs/DEPLOY.md)).
- **Akun Kontributor:** dapat langsung mendaftar di halaman `/register`.
