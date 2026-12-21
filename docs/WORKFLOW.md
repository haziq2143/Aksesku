# Workflow Tim AksesKu
## Next.js + Prisma + PostgreSQL

**Versi:** 2.1 — Tim 3 orang (diselaraskan dengan `docs/CONTEXT.md` dan `docs/CONTRACT.md`)  
**Tujuan:** pekerjaan paralel yang terintegrasi, minim konflik, dan tetap dapat dipahami seluruh anggota.

---

## 1. Stack dan Prinsip Kerja

### Stack yang Dikunci
- Next.js App Router + TypeScript (`src/`)
- React + Tailwind CSS
- PostgreSQL + Prisma ORM (ID CUID string)
- Zod (validasi server)
- Auth.js (`next-auth` v5) Credentials + `bcryptjs`
- Leaflet + `react-leaflet` + OpenStreetMap
- Vitest (unit test)
- Vercel + PostgreSQL terkelola

MVP menggunakan satu aplikasi Next.js. Tidak ada backend NestJS/Express terpisah.

### Lima Prinsip
1. **Kontrak data dulu.** Semua peran mengacu ke `docs/CONTRACT.md` dan `docs/DESIGN.md`.
2. **Satu pemilik per folder.** Hindari dua orang mengedit file yang sama.
3. **Deploy skeleton sejak awal.** Aplikasi bisa dibuka di Vercel sebelum fitur lengkap.
4. **`main` selalu stabil.** Semua perubahan melalui branch dan Pull Request.
5. **Semua anggota memahami kode.** Kode berbantuan AI tetap harus bisa dijelaskan ke tim dan juri.

---

## 2. Pembagian Peran & Kepemilikan Folder (Terkunci)

### Orang 1 — Backend / Data (BE)
**Pemilik:**
- `prisma/`
- `src/server/` (termasuk `src/server/score/ScoreService.ts`, query detail/moderasi)
- `src/actions/` (Server Actions: `submitChecklist`, `proposePlace`, moderasi, register)
- `src/app/api/` (Route Handlers: `/api/places`, `/api/criteria`, `/api/categories`, `/api/auth/[...nextauth]`)
- `src/lib/` (termasuk `src/lib/prisma.ts`, helper validasi/rate-limit)
- `src/config/` (termasuk `src/config/scoring.ts`)
- `src/auth.ts`, `src/auth.config.ts`, `src/proxy.ts`
- `tests/`

**Tanggung jawab:**
- Prisma schema, migration, seed (idempotent).
- Auth.js v5, role (`CONTRIBUTOR`, `ADMIN`), `requireUser()`, `requireRole('ADMIN')`.
- Server Actions kontribusi & moderasi, validasi Zod, rate limit.
- `ScoreService`, `recalculatePlace`, dan unit test Vitest.

**Tidak mengubah:** komponen UI (`src/components/`), halaman UI (`page.tsx`/`layout.tsx`), styling global, `public/`.

### Orang 2 — Frontend (FE)
**Pemilik:**
- `src/components/` (`ui/`, `map/`, `places/`, `submissions/`, `admin/`)
- `src/app/**/page.tsx` dan `src/app/**/layout.tsx`
- `src/app/globals.css`
- `public/` (aset UI & `public/mock/places.json`)
- Konfigurasi tema Tailwind

**Tanggung jawab:**
- Sistem desain sesuai `docs/DESIGN.md` (token warna WCAG AA, font Atkinson Hyperlegible + Bricolage Grotesque).
- Peta Leaflet + marker berbentuk + bottom sheet/panel samping + daftar alternatif teks.
- Halaman detail fasilitas, form checklist 17 item, form ajukan lokasi, `/me/submissions`, login/register, dan tampilan `/admin`.
- Responsif (360px–1280px), aksesibilitas keyboard & screen reader, loading/error/empty states.

**Tidak mengubah:** `prisma/`, `src/server/`, `src/actions/`, `src/app/api/`, `src/lib/`, `src/config/`, `src/auth.ts`, `src/auth.config.ts`, `src/proxy.ts`. **FE tidak pernah mengimpor Prisma.**

### Orang 3 — Integrator / QA / Product (INT)
**Pemilik:**
- `docs/` (`PRD.md`, `WORKFLOW.md`, `CONTEXT.md`, `CONTRACT.md`, `DESIGN.md`, `PROMPTS.md`, `DEPLOY.md`)
- `README.md`, `.env.example`, `.github/`
- `scripts/` (validasi & impor CSV lokasi terverifikasi)
- Konfigurasi deploy Vercel

**Tanggung jawab:**
- Menjaga kontrak antar BE dan FE tetap sinkron.
- Menyiapkan 15–20 lokasi terverifikasi (`docs/seed-locations.csv`).
- Review PR, integrasi branch, uji end-to-end (`docs/E2E_CHECKLIST.md`) dan aksesibilitas (`docs/A11Y_CHECKLIST.md`).
- Deploy Vercel, smoke test produksi, README, materi proposal, Q&A juri, dan video demo cadangan.

---

## 3. Struktur Proyek

```text
aksesku/
├── .github/
│   └── pull_request_template.md
├── docs/
│   ├── PRD.md
│   ├── WORKFLOW.md
│   ├── CONTEXT.md
│   ├── CONTRACT.md
│   ├── DESIGN.md
│   ├── PROMPTS.md
│   └── DEPLOY.md
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── public/
│   └── mock/                # data fiktif simulator landing (bukan data fasilitas)
├── scripts/                 # validasi/impor CSV lokasi terverifikasi
├── src/
│   ├── actions/          # BE — Server Actions mutasi
│   ├── app/
│   │   ├── api/          # BE — Route Handlers JSON publik + auth
│   │   ├── admin/        # FE — halaman moderasi
│   │   ├── map/          # FE — peta interaktif layar penuh
│   │   ├── places/       # FE — detail, tambah lokasi, kontribusi
│   │   ├── me/           # FE — kontribusi saya
│   │   ├── login/        # FE — halaman login
│   │   ├── register/     # FE — halaman daftar
│   │   ├── globals.css   # FE — token CSS & Tailwind
│   │   ├── layout.tsx    # FE — layout utama
│   │   └── page.tsx      # FE — landing page + simulator
│   ├── components/       # FE — ui/, map/, places/, submissions/, landing/
│   ├── config/           # BE — scoring.ts (sumber konstanta tunggal)
│   ├── lib/              # BE — prisma.ts, auth/rate-limit/scroll helpers
│   ├── server/           # BE — score/, places/, submissions/, moderation/
│   ├── auth.ts           # BE — konfigurasi Auth.js v5 + provider Credentials
│   ├── auth.config.ts    # BE — konfigurasi Auth.js kompatibel Edge
│   └── proxy.ts          # BE — proteksi route (Next.js 16, pengganti middleware)
├── tests/                # BE — unit test Vitest
├── .env.example
├── package.json
└── README.md
```

---

## 4. Aturan Git & Pull Request

- `main` selalu dalam kondisi bisa di-build dan dijalankan.
- Satu tugas = satu branch = satu PR fokus. Contoh: `docs/setup-repo`, `chore/init-next`, `feat/be-foundation`, `feat/fe-design-system`, `feat/be-scoring`, `feat/fe-map`.
- Sebelum membuka PR:
  ```bash
  git pull --rebase origin main
  npm run typecheck
  npm run lint
  npm run test
  npm run build
  ```
- Minimal 1 anggota tim lain mereview PR sebelum merge.
- **Jangan pernah** force-push ke `main` atau commit `.env` / secret.

---

## 5. Aturan Prisma & Database

- Hanya BE yang mengubah `prisma/schema.prisma` dan membuat migrasi.
- Perubahan schema diumumkan ke FE dan INT sebelum merge.
- Seed wajib idempotent (`upsert`). `db:seed` hanya mengisi data inti + admin dari `SEED_ADMIN_*`; `db:seed:demo` mengisi 10 tempat fiktif dan hanya untuk lokal/demo, bukan produksi.
- Impor lokasi terverifikasi memakai dry-run default lalu `-- --apply`; baris `FIELD` yang sudah ada tidak pernah ditimpa dan konflik apa pun membatalkan seluruh impor. Provenance (`source_url`, `verified_by`, `verified_at`) divalidasi/diarsipkan di CSV karena belum ada kolom DB.
- Jangan mengedit migrasi yang sudah di-commit; buat migrasi baru.
- Jangan jalankan `prisma migrate reset` pada database bersama/produksi.

---

## 6. Ritme Koordinasi & Rencana Kerja 10 Hari

**Sync harian:**
- **Pagi (10 menit):** selesai kemarin, target hari ini, blocker.
- **Siang (bila ada blocker):** koordinasi perubahan kontrak/lintas peran secara tertulis.
- **Malam (merge window):** review PR, cek build/test, smoke test oleh INT.

| Tanggal | Backend/Data (BE) | Frontend (FE) | Integrator/QA (INT) |
|---|---|---|---|
| **18 Des (H1)** | Fondasi Prisma + Auth.js (`feat/be-foundation`) | Fondasi layout & kerangka halaman (`feat/fe-foundation`) | Setup repo/docs/kontrak + init Next.js + deploy skeleton |
| **19 Des (H2)** | `scoring.ts`, seed 17 kriteria + 4 profil + demo, `/api/places` | Sistem desain (`feat/fe-design-system`) + peta Leaflet mock (`feat/fe-map`) | Templat `docs/seed-locations.csv` + skrip validasi |
| **20 Des (H3)** | `submitChecklist`, `proposePlace`, FR-09, rate limit | Form checklist, tambah lokasi, `/me/submissions` | Uji alur auth & review kontrak |
| **21 Des (H4)** | `ScoreService`, `recalculatePlace`, unit test Vitest | Halaman detail `/places/[id]` (data dummy sesuai kontrak) | Verifikasi skenario hitung skor |
| **22 Des (H5)** | `getPlaceDetail`, filter & bbox `/api/places` | Integrasi data nyata + polesan peta (`feat/fe-map-polish`) | Uji integrasi lintas profil |
| **23 Des (H6)** | Aksi moderasi admin + `getModerationQueue` | Halaman antrean moderasi `/admin` | Uji alur kontribusi → moderasi → skor berubah |
| **24 Des (H7)** | Perbaikan bug & audit keamanan | Audit & polesan UI (`UI-C`, `UI-E`), responsif & a11y | Checklist E2E & A11y, impor 15–20 lokasi terverifikasi |
| **25 Des (H8)** | Stabilkan DB & produksi | Perbaikan UI hasil uji mobile | Deploy produksi Vercel + smoke test live |
| **26 Des (H9)** | Bugfix final | Screenshot & bugfix final | `README.md`, `docs/SCORING.md`, `docs/QNA_JURI.md`, video cadangan |
| **27 Des (H10)** | Code freeze & latihan teknis | Code freeze & latihan demo | Audit repo, final check, latihan presentasi 10 menit |
| **28 Des** | Buffer | Buffer | Pengumpulan |

**Prioritas mutlak:** jika jadwal mundur, potong fitur P1 — jangan pernah mengurangi validasi server, otorisasi, atau pengujian alur inti P0.

---

## 7. Aturan Memakai AI Coding Agent

1. Buka sesi baru untuk setiap tugas/branch (daftar prompt siap pakai ada di `docs/PROMPTS.md`).
2. Pastikan agent membaca `docs/CONTEXT.md`, `docs/CONTRACT.md`, dan `src/config/scoring.ts` (plus `docs/DESIGN.md` untuk FE).
3. Minta rencana singkat terlebih dahulu, setujui, baru izinkan menulis kode.
4. Pastikan agent tidak mengubah file di luar folder peran dan tidak mengerjakan fitur P1/P2.
5. Jangan pernah menempelkan isi `.env` atau kredensial ke chat agent.
6. Review diff, jalankan test & aplikasi, dan pastikan kamu paham setiap baris kode sebelum PR.
