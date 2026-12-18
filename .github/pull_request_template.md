## Ringkasan Perubahan

<!-- Jelaskan secara singkat apa yang diubah dan mengapa. -->

## Peran & Cakupan

- [ ] Backend (`BE`)
- [ ] Frontend (`FE`)
- [ ] Integrator / QA (`INT`)
- [ ] Perubahan kontrak (`docs/CONTRACT.md`) — wajib review BE & FE

## Daftar File Utama yang Diubah

-

## Definition of Done (Wajib Diperiksa)

- [ ] Aplikasi dapat dijalankan bersih dari `npm run db:migrate` + `npm run db:seed` (bila menyentuh DB).
- [ ] Bentuk data, enum, endpoint, dan Server Action sesuai `docs/CONTRACT.md` (dan `docs/DESIGN.md` untuk UI).
- [ ] Tidak mengubah file/folder milik peran lain tanpa koordinasi eksplisit.
- [ ] Semua input mutasi divalidasi dengan Zod di server (bukan hanya validasi browser).
- [ ] Semua aksi terlindungi memeriksa autentikasi & otorisasi role di server (`requireUser` / `requireRole`).
- [ ] FE tidak mengimpor Prisma; BE tidak mengubah komponen UI.
- [ ] Pemeriksaan lulus: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build` (sesuai cakupan).
- [ ] Sudah diuji melalui unit test (BE) atau uji layar ponsel 360px + navigasi keyboard (FE).
- [ ] Tidak ada `.env`, secret, token, atau data pribadi yang ikut ter-commit.
- [ ] Penulis memahami seluruh kode di PR ini dan siap menjelaskannya ke tim/juri.

## Catatan Pengujian / Bukti

<!-- Tempel ringkasan hasil test, perintah yang dijalankan, atau screenshot untuk perubahan UI. -->
