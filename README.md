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

3. **Siapkan database PostgreSQL dan jalankan migrasi + seed** *(setelah schema Prisma tersedia dari branch BE)*:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```

4. **Jalankan server development:**
   ```bash
   npm run dev
   ```
   Buka [http://localhost:3000](http://localhost:3000).

---

## Skrip npm

| Perintah | Kegunaan |
|---|---|
| `npm run dev` | Menjalankan server development Next.js |
| `npm run build` | Build produksi Next.js |
| `npm run start` | Menjalankan hasil build produksi |
| `npm run lint` | Menjalankan ESLint |
| `npm run typecheck` | Pemeriksaan tipe TypeScript (`tsc --noEmit`) |
| `npm run test` | Menjalankan unit test Vitest |
| `npm run db:migrate` | Menjalankan `prisma migrate dev` (lokal) |
| `npm run db:seed` | Menjalankan `prisma db seed` |

---

## Struktur Folder & Kepemilikan

| Peran | Folder / Area |
|---|---|
| **INT** | `README.md`, `.env.example`, `.github/`, `docs/`, `scripts/`, konfigurasi deploy |
| **BE** | `prisma/`, `src/server/`, `src/app/api/`, `src/actions/`, `src/lib/`, `src/config/`, `src/auth.ts`, `src/middleware.ts`, `tests/` |
| **FE** | `src/components/`, `src/app/**/page.tsx`, `src/app/**/layout.tsx`, `src/app/globals.css`, `public/` |

---

## Akun Demo

*(Akan diisi setelah seed dan autentikasi selesai diimplementasikan. Jangan gunakan kredensial produksi atau data pribadi sungguhan.)*

- **Admin:** —
- **Kontributor:** —

---

## Deployment

*(Akan diisi setelah deployment produksi aktif. Lihat panduan lengkap di [docs/DEPLOY.md](docs/DEPLOY.md).)*

- **URL Aplikasi:** —
- **Status:** Skeleton Hari 1
