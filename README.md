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

## Dokumen Kerja Tim

Sebelum mulai mengubah kode, baca dokumen utama di folder `docs/`:

- [docs/CONTEXT.md](docs/CONTEXT.md) — konteks produk, aturan wajib, dan kepemilikan folder (INT / BE / FE)
- [docs/CONTRACT.md](docs/CONTRACT.md) — sumber kebenaran enum, API JSON, Server Actions, dan aturan scoring
- [docs/DESIGN.md](docs/DESIGN.md) — sistem desain, palet warna WCAG AA, wireframe, dan microcopy
- [docs/PRD.md](docs/PRD.md) — kebutuhan produk dan cakupan MVP P0
- [docs/WORKFLOW.md](docs/WORKFLOW.md) — pembagian peran, aturan Git/PR, dan jadwal 10 hari
- [docs/PROMPTS.md](docs/PROMPTS.md) — daftar prompt per peran dan hari
- [docs/DEPLOY.md](docs/DEPLOY.md) — panduan deployment Vercel & PostgreSQL
- [docs/E2E_CHECKLIST.md](docs/E2E_CHECKLIST.md) — status verifikasi alur P0 (otomatis, database/HTTP lokal, manual)
- [docs/A11Y_CHECKLIST.md](docs/A11Y_CHECKLIST.md) — checklist aksesibilitas dan hal yang belum diuji di browser
- [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md) — audit H7, temuan, dan risiko residual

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
| `npm run db:import-seed -- --file docs/seed-locations.csv [--apply]` | Dry-run (default) atau terapkan impor CSV lokasi terverifikasi dengan proteksi FIELD/provenance |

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

## Deployment

Lihat panduan lengkap di [docs/DEPLOY.md](docs/DEPLOY.md).

- **URL Aplikasi:** belum ada — belum di-push/di-deploy
- **Status:** implementasi P0 dan perbaikan H7/H8 tersedia lokal; verifikasi lokal (unit test, typecheck, lint, build, PostgreSQL lokal, HTTP/Auth.js) lulus, sedangkan uji browser/SR/zoom/320px dan deploy produksi **belum dilakukan** (menunggu data terverifikasi, akses, dan izin eksplisit)
