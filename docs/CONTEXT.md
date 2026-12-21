# AksesKu — Context untuk Semua Kontributor dan AI Agent

Dokumen ini adalah konteks kerja bersama untuk seluruh anggota tim (BE, FE, INT) dan AI agent yang membantu pengembangan AksesKu. Baca dokumen ini sebelum mengubah kode.

## 1. Identitas Produk

**AksesKu** adalah platform peta web yang membantu masyarakat, khususnya penyandang disabilitas dan lansia, mengetahui kondisi aksesibilitas fasilitas publik sebelum berkunjung.

Aksesibilitas dinilai melalui checklist terstruktur (17 kriteria A1–F2). Hasilnya ditampilkan sebagai:
- skor aksesibilitas berdasarkan profil kebutuhan pengguna;
- rincian skor per kategori A–F dan item checklist yang bermasalah (`NO` / `PARTIAL`);
- indikator kualitas data: jumlah kontributor, persentase kelengkapan data, dan tanggal pembaruan.

Profil kebutuhan MVP:
1. Pengguna kursi roda (`WHEELCHAIR` / `wheelchair`)
2. Tunanetra / hambatan penglihatan (`BLIND` / `blind`)
3. Tuli / hambatan pendengaran (`DEAF` / `deaf`)
4. Lansia (`ELDERLY` / `elderly`)

**Prinsip produk:** transparan, dapat dipahami, inklusif, dan jujur terhadap keterbatasan data. Skor AksesKu bukan sertifikasi atau penilaian resmi pemerintah.

## 2. Konteks Kompetisi

- **Kompetisi:** IT Competition 2026 — HIMATIF Polindra (Web Development)
- **Tema:** Empowering Innovation Through Technology — Subtema: Pelayanan Publik
- **Tim:** 3 orang (Backend/Data, Frontend, Integrator/QA)
- **Prioritas kualitas:** aplikasi berjalan stabil, aman, aksesibel, mudah didemokan, dan kodenya dapat dipahami serta dipertanggungjawabkan oleh seluruh anggota tim.
- Setelah batas pengumpulan, source code dibekukan. Sisakan waktu untuk pengujian, deployment, dokumentasi, dan pemeriksaan akhir.

## 3. Stack yang Dikunci

Gunakan stack berikut kecuali ada keputusan eksplisit dari tim:

- **Framework:** Next.js App Router + TypeScript (`src/` directory)
- **UI & Styling:** React + Tailwind CSS
- **Database:** PostgreSQL
- **ORM:** Prisma (ID entitas menggunakan CUID string `@default(cuid())`)
- **Validasi:** Zod (wajib di server)
- **Autentikasi:** Auth.js (`next-auth` v5) Credentials provider + `bcryptjs` (role disimpan di `User` dan diteruskan ke session)
- **Peta:** Leaflet + `react-leaflet` + OpenStreetMap
- **Testing:** Vitest
- **Deployment:** Vercel + provider PostgreSQL terkelola yang kompatibel dengan Prisma
- **Arsitektur:** satu aplikasi full-stack Next.js (tanpa backend terpisah seperti NestJS/Express/Laravel)

## 4. Prioritas Scope (Dibekukan di P0)

### P0 — Wajib selesai
1. Peta interaktif fasilitas publik (Leaflet + OSM) dengan marker berwarna + berbentuk sesuai label skor.
2. Pencarian fasilitas, filter kategori, dan filter profil kebutuhan (`wheelchair`, `blind`, `deaf`, `elderly`).
3. Halaman detail fasilitas (`/places/[id]`) dengan skor profil aktif, ringkasan 4 profil, skor kategori A–F, dan item bermasalah.
4. Indikator kualitas data: jumlah kontributor, persentase kelengkapan, tanggal pembaruan, status `Data terbatas` / `Data belum tersedia`.
5. Form kontribusi checklist 17 item (`/places/[id]/contribute`) dan daftar kontribusi sendiri (`/me/submissions`).
6. Pengajuan fasilitas baru (`/places/new`) dengan status `PENDING`.
7. Autentikasi dan role: pengunjung (tamu, tidak disimpan di DB), kontributor (`CONTRIBUTOR`), admin (`ADMIN`).
8. Mesin perhitungan skor (`ScoreService`) deterministik dengan unit test Vitest.
9. Moderasi admin (`/admin`) untuk menyetujui/menolak kontribusi dan fasilitas baru, memicu perhitungan ulang `PlaceScore`.

### P1 — Dikerjakan HANYA setelah seluruh alur P0 end-to-end stabil
- Laporan fasilitas rusak (`IssueReport`).
- Impor data OpenStreetMap tambahan.
- Dashboard statistik admin lanjutan.
- Unggah foto bukti (`SubmissionPhoto`) dengan validasi MIME/isi/ukuran dan storage aman.

### P2 — Ditunda di luar target kompetisi
- Mode kontras tinggi & pengaturan ukuran teks lanjutan.
- Ekspor PDF/CSV.
- Lapisan sensori (kebisingan, keramaian, pencahayaan) dan slot waktu.
- Navigasi turn-by-turn / rute.
- Aplikasi mobile native dan penilaian foto otomatis AI/computer vision.

**Aturan keras scope:** Jangan mulai mengerjakan P1/P2 sebelum alur `peta → detail → kontribusi → moderasi → pembaruan skor` berjalan end-to-end dan terverifikasi.

## 5. Sumber Kebenaran (Urutan Prioritas)

Jika terdapat perbedaan informasi, gunakan urutan prioritas berikut:

1. `docs/CONTRACT.md` — kontrak data, enum, endpoint JSON, Server Actions, aturan bisnis scoring, dan izin peran.
2. `src/config/scoring.ts` — satu-satunya sumber konstanta angka scoring (bobot dasar 17 kriteria, multiplier kategori & override item `D1`/`B2`/`D3`, ambang label & warna token).
3. `docs/DESIGN.md` — sistem desain, palet WCAG AA, tipografi, wireframe, microcopy, dan aturan aksesibilitas UI.
4. `docs/PRD.md` — kebutuhan produk, scope MVP, dan alur pengguna.
5. `docs/WORKFLOW.md` — pembagian tugas, aturan Git/PR, dan rencana kerja 10 hari.
6. `docs/CONTEXT.md` — konteks bersama dan aturan wajib ini.

Jika dokumen bertentangan atau kontrak belum jelas, **jangan menebak**. Laporkan konflik dan usulkan revisi kontrak sebelum menulis kode.

## 6. Pembagian Kepemilikan Folder (Terkunci)

Setiap peran memiliki batas folder jelas agar kerja paralel minim konflik merge:

| Peran | Boleh mengubah | Tidak boleh mengubah tanpa koordinasi |
|---|---|---|
| **INT** (Integrator/QA) | `README.md`, `.env.example`, `.github/`, `docs/`, `scripts/`, konfigurasi deploy (`vercel.json`) | Logika fitur BE (`prisma/`, `src/server/`, `src/actions/`) dan komponen UI FE (`src/components/`) |
| **BE** (Backend/Data) | `prisma/`, `src/server/`, `src/app/api/`, `src/actions/`, `src/lib/`, `src/config/`, `src/auth.ts`, `src/auth.config.ts`, `src/proxy.ts`, `tests/` | `src/components/`, `src/app/**/page.tsx`, `src/app/**/layout.tsx`, `src/app/globals.css`, `public/` |
| **FE** (Frontend) | `src/components/`, `src/app/**/page.tsx`, `src/app/**/layout.tsx`, `src/app/globals.css`, `public/`, konfigurasi tema Tailwind | `prisma/`, `src/server/`, `src/actions/`, `src/app/api/`, `src/lib/`, `src/config/`, `src/auth.ts`, `src/auth.config.ts`, `src/proxy.ts` |

**Aturan pemisahan keras:**
- FE memanggil fungsi server (Server Actions di `src/actions/`, server query di `src/server/`, atau Route Handler di `src/app/api/`) sesuai bentuk di `docs/CONTRACT.md`.
- **FE dilarang mengimpor Prisma** (`@prisma/client` atau `src/lib/prisma`).
- **BE tidak menyentuh komponen UI** atau styling.
- Perubahan `package.json` / dependensi harus disepakati tim.

## 7. Aturan Wajib untuk Semua Kontributor dan AI Agent

1. **Pahami sebelum mengubah.** Baca `docs/CONTEXT.md`, `docs/CONTRACT.md`, `src/config/scoring.ts` (serta `docs/DESIGN.md` untuk FE), dan cek `git status` sebelum bekerja.
2. **Satu tugas = satu branch = satu PR kecil.** Jangan commit langsung ke `main`.
3. **Batasi ruang lingkup.** Ubah hanya file di dalam folder kepemilikan peran dan cakupan tugas.
4. **Jaga kontrak.** Jangan mengubah nama field, enum, endpoint, atau tanda tangan Server Action tanpa memperbarui `docs/CONTRACT.md` dan persetujuan BE + FE.
5. **Validasi input di server dengan Zod.** Validasi di browser hanya untuk kenyamanan UX, bukan pengamanan.
6. **Otorisasi role di server pada setiap aksi terlindungi.** `src/proxy.ts` (pengganti `middleware.ts` di Next.js 16) adalah lapis tambahan, bukan pengganti pemeriksaan `requireUser()` / `requireRole('ADMIN')` di dalam setiap Server Action dan Route Handler.
7. **Prisma hanya di kode server.** Jangan pernah mengimpor Prisma atau rahasia dari Client Component.
8. **Jangan membuat mekanisme password/session sendiri.** Gunakan Auth.js (`next-auth` v5) + `bcryptjs`.
9. **Rahasia hanya di `.env`.** Jangan pernah commit `.env`, API key, password produksi, atau menempelkan nilai rahasia ke chat/prompt agent. Commit hanya `.env.example` dengan nilai kosong/placeholder.
10. **Aksesibilitas wajib (PRD §11 & `docs/DESIGN.md`).** Kontras minimal WCAG AA, target sentuh minimal 44x44px, fokus keyboard jelas, label form dan `fieldset`/`legend` lengkap, `prefers-reduced-motion`, dan **informasi tidak pernah hanya lewat warna**.
11. **Scoring deterministik dan teruji.** Semua angka scoring bersumber dari `src/config/scoring.ts`; `ScoreService` adalah modul domain murni tanpa Prisma/UI dan wajib memiliki unit test Vitest.
12. **Jujur terhadap keterbatasan data.** Jangan mengarang skor untuk lokasi tanpa kontribusi `APPROVED` (termasuk data OSM/seed). Tampilkan `Data belum tersedia` atau lencana `Data terbatas` sesuai aturan. Skor bukan sertifikasi resmi.
13. **Jaga migrasi database.** Jangan mengedit file migrasi yang sudah di-commit; buat migrasi baru. Jangan jalankan `migrate reset` pada database bersama/produksi.
14. **Uji sebelum selesai.** Jalankan pemeriksaan relevan (`npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`) dan laporkan hasilnya secara jujur.
15. **Setiap anggota wajib memahami kodenya.** Kode berbantuan AI tetap harus bisa dijelaskan kepada tim dan juri.
16. **Data demo dan impor terverifikasi dipisahkan.** `npm run db:seed:demo` / `public/mock/places.json` adalah fiksi berlabel simulasi dan tidak boleh dianggap fasilitas terverifikasi. Impor hanya menerima baris CSV dengan `source_url`, `verified_by`, `verified_at` valid, tidak pernah menimpa `FIELD`, dan memeriksa konflik baris sebelum penulisan. Baris OSM beridentitas unik `(osmType, osmId)` dari `source_url` sehingga impor ulang idempoten; provenance (`sourceUrl`, `verifiedBy`, `verifiedAt`, `osmSnapshotAt`, `provinceSlug`) tersimpan di tabel `Place` dan ringkasan batch di `OsmImportBatch` (via `--meta`). Konflik non-OSM/multi-match membatalkan sebelum penulisan; bila error terjadi di tengah penulisan batch, jalankan ulang perintah yang sama untuk menuntaskan.

## 8. Standar Laporan Penyelesaian Tugas

Setiap selesai mengerjakan tugas/PR, ringkas dengan jujur:
1. Ringkasan implementasi.
2. Daftar file yang diubah/dibuat.
3. Keputusan atau asumsi yang dipakai.
4. Perintah pemeriksaan (`typecheck`, `lint`, `test`, `build`) dan hasilnya.
5. Risiko, hal yang belum diverifikasi, atau permintaan lintas peran (jika ada).
