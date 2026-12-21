# Checklist E2E — AksesKu (H7/H8)

Tanggal verifikasi: 20–21 Desember 2026  
Lingkungan: Windows 11, Node.js lokal, branch `main` (belum di-commit/di-push).  
Cakupan: alur P0 (peta → detail → kontribusi → moderasi → skor) dan kesiapan deploy.

> **Kejujuran status:** sesi ini memverifikasi logika lewat unit/integration test, typecheck, lint, build produksi, **PostgreSQL lokal live** (transaksi/race dengan data sementara yang dibersihkan), dan **HTTP/Auth.js lokal** (`next start` dengan akun sementara yang dibersihkan). **Belum ada pengujian browser nyata (Playwright/manual), screen reader, axe/kontras, zoom 200%, lebar 320px, impor data nyata, atau smoke test terhadap deployment Vercel/produksi.** Item tersebut tidak boleh dilaporkan sebagai lulus.

## Ringkasan verifikasi

| Pemeriksaan | Status | Bukti |
|---|---|---|
| `npm run typecheck` | Lulus | `tsc --noEmit` tanpa error |
| `npm run lint` | Lulus | `eslint` tanpa error |
| `npm test` | Lulus | 15 file, 87 test (lihat `tests/`) |
| `npx next build` | Lulus | Kompilasi + typecheck + seluruh route + Proxy; `npm run build` lokal dapat terkena `EPERM` saat `prisma generate` (lihat catatan) |
| `npx prisma migrate deploy` (lokal) | Lulus | 2 migrasi diterapkan; indeks parsial `Submission_userId_placeId_active_key` terkonfirmasi via `pg_indexes` |
| Uji live DB lokal | Lulus | Registrasi/duplikat/race, submit + revisi PENDING/APPROVED, hitung ulang skor, partial unique index `P2002`, approve/reject idempoten/race, transisi Place; semua data sementara dihapus dan baseline `users=2, places=0, submissions=0, scores=0` kembali |
| HTTP/Auth.js lokal | Lulus | Landing/header/API publik, redirect tamu (termasuk contribute), login benar/salah/email tak dikenal, sesi role/id, `/admin` 403 kontributor, `/places/new` & `/me/submissions` 200, detail hilang 404, logout; akun sementara dihapus |
| `npm run db:import-seed` | Lulus (perilaku negatif) | CSV header-only ditolak dengan pesan jelas; exit code 1 |
| Impor 15–20 lokasi terverifikasi | **Tertunda** | `docs/seed-locations.csv` masih kosong (hanya header); menunggu data terverifikasi tim |
| Browser/manual & aksesibilitas | **Belum diuji** | Lihat `docs/A11Y_CHECKLIST.md`; tidak ada Playwright/Cypress di repo |

## Alur E2E P0

Status yang dipakai: `Otomatis lulus` = unit/integration test lulus; `Live lokal lulus` = dijalankan terhadap PostgreSQL/HTTP lokal dan data sementara dibersihkan; `Kode ditinjau` = sudah dibaca/diperbaiki tetapi belum dijalankan di browser; `Belum diuji` = belum ada bukti; `Tertunda` = terblokir data/akses.

| ID | Alur | Hasil yang diharapkan | Status / bukti |
|---|---|---|---|
| E2E-01 | Buka `/` (landing) | Landing tampil dengan label "Data contoh (simulasi)", kategori nyata, CTA ke `/map?profile=&category=`; tidak ada tautan `/places/contoh-*` | HTTP lokal 200 + label/tidak ada tautan lama dicek; visual/browser **Belum diuji** |
| E2E-02 | Buka `/map` | Peta Leaflet memuat tile OSM dengan atribusi; daftar alternatif teks, state memuat/kosong/error + retry, tanpa auto-pilih lokasi | HTTP lokal 200; `tests/places-api.test.ts` lulus; render Leaflet/klik marker **Belum diuji** di browser |
| E2E-03 | Filter profil di `/map` | Skor, label, urutan, marker berubah untuk 4 profil; `ProfileSwitcher` radiogroup roving-tabindex + panah/Home/End; perubahan diumumkan | API `?profile=blind` HTTP lokal 200; kode + unit ditinjau; browser/SR **Belum diuji** |
| E2E-04 | Cari/filter kategori di `/map` | Query `q`, `category`, `bbox`, `min_score`, `limit` tervalidasi Zod; `bbox` invalid 400; URL `?profile=&category=` tersinkron; filter kategori/reset tersedia di mobile | HTTP `bbox=invalid` → 400 `VALIDATION_ERROR`; `tests/places-api.test.ts` lulus; interaksi UI **Belum diuji** |
| E2E-05 | Pilih lokasi → `/places/[id]` | Detail menampilkan skor per profil, kategori A–F (termasuk `answered_count`/`total_count`), item bermasalah, kontributor, kelengkapan, tanggal; non-APPROVED tersembunyi | `tests/place-detail.test.ts` lulus; HTTP detail tidak ada → 404; UI browser **Belum diuji** |
| E2E-06 | Registrasi akun | Email unik (duplikat/race `P2002` → `CONFLICT`), password 8–128 karakter dan ≤72 byte, akun `CONTRIBUTOR` | Unit test + live lokal: action membuat akun, duplikat `CONFLICT`, dua request email sama bersamaan → satu sukses satu `CONFLICT`; submit form di browser **Belum diuji** |
| E2E-07 | Login/logout | Kredensial salah dan email tak dikenal ditolak tanpa sesi; email tak dikenal tetap bcrypt dummy; sesi membawa id/role; logout menghapus sesi | Live HTTP/Auth.js lokal lulus (salah, tak dikenal, benar, role `CONTRIBUTOR`, logout); UI form browser **Belum diuji** |
| E2E-08 | Ajukan lokasi baru `/places/new` | Hanya user login; Zod validasi; kategori aktif; rate limit proposal; status `PENDING`, `source=FIELD`, `createdById` session | Unit `tests/submissions.test.ts` lulus; HTTP `/places/new` 200 untuk kontributor; action live/browser **Belum diuji** |
| E2E-09 | Kirim checklist `/places/[id]/contribute` | Hanya user login; 17 kriteria aktif; minimal 1 non-`unknown`; submission aktif lama `SUPERSEDED`; response `supersededCount`; skor dihitung ulang bila ada APPROVED yang digantikan | Unit + live DB lokal lulus (submit PENDING, revisi PENDING → 1 aktif, pesan revisi); UI browser **Belum diuji** |
| E2E-10 | Revisi setelah ada kontribusi `APPROVED` | Submission lama `SUPERSEDED` dan `PlaceScore` langsung dihitung ulang dalam transaksi yang sama; skor kosong (4 baris `null`) sampai revisi disetujui | Unit + live DB lokal lulus (approve → 4 skor non-null; revisi → 4 skor `null`, completeness 0, contributor 0) |
| E2E-11 | Moderasi admin `/admin` | Non-admin → 403; tamu → redirect login; approve/reject submission & place bersyarat, idempoten, aman race; approve menghitung ulang skor | Live DB lokal (approve/reject/idempoten/race, place transition) + unit `moderation-transaction.test.ts` lulus; HTTP guest redirect & kontributor 403 lulus; login admin + klik UI **Belum diuji** |
| E2E-12 | Skor setelah moderasi | `/api/places` dan `/places/[id]` menampilkan skor baru; tidak ada skor tanpa APPROVED; label/angka konsisten (`toDisplayScore`) | Live DB lokal jumlah/nilai `PlaceScore` lulus; unit `score-service`, `place-detail`, `display-score` lulus; render browser **Belum diuji** |
| E2E-13 | RBAC halaman & API | `src/proxy.ts` mengalihkan tamu dari `/places/new`, `/me*`, `/places/:id/contribute`; `/admin` khusus admin; Server Action tetap memeriksa `requireUser`/`requireRole` | HTTP lokal: tamu redirect `/admin`, `/places/new`, `/me/submissions`, `/places/:id/contribute`; kontributor 403 `/admin`, 200 `/places/new` & `/me/submissions`; UI browser **Belum diuji** |
| E2E-14 | API publik `/api/places`, `/api/categories`, `/api/criteria` | Hanya tempat `APPROVED`; data kosong jujur (`count:0`); error validasi 400 konsisten; kategori & 17 kriteria termuat | Live HTTP lokal lulus (data kosong, filter, `bbox` 400, kategori `rumah-sakit`, 17 kriteria, 4 answers) |
| E2E-15 | Impor lokasi terverifikasi | Validasi `source_url`/`verified_by`/`verified_at`, data contoh ditolak; FIELD tidak pernah ditimpa; konflik/multi-match membatalkan seluruh transaksi; tanpa PlaceScore; provenance hanya di CSV | `tests/seed-import-validation.test.ts` + `seed-import-apply.test.ts` lulus; dry-run header-only exit 1; impor nyata **Tertunda** (CSV belum berisi data) |
| E2E-16 | Smoke test produksi Vercel | `/`, `/map`, detail, login, kontribusi, admin berjalan di domain produksi dengan PostgreSQL terkelola | **Tertunda** — menunggu persetujuan push/deploy, target, dan akses environment |

## Yang belum dicakup otomatis

- Belum ada Playwright/Cypress di repositori; seluruh interaksi browser (klik marker, bottom sheet mobile, keyboard, fokus, zoom 200%, lebar 320px) belum diuji mesin/manual.
- Belum ada data lokasi terverifikasi di `docs/seed-locations.csv`; jangan memakai `prisma/seed-demo-places.ts` (10 tempat fiktif) atau `public/mock/places.json` sebagai data produksi/terverifikasi.
- Belum ada deploy atau push ke GitHub (menunggu izin eksplisit pengguna); database produksi belum disentuh.
- Pemeriksaan aksesibilitas dengan screen reader/axe/kontras nyata belum dijalankan (lihat `docs/A11Y_CHECKLIST.md`).

## Prosedur manual sebelum rilis

1. Siapkan database PostgreSQL lokal/preview, isi `.env` lokal (jangan pernah commit atau tempel nilainya ke chat).
2. Jalankan `npx prisma migrate deploy`, `npm run db:seed`, lalu `npm run db:import-seed -- --apply` setelah CSV berisi data terverifikasi.
3. Jalankan `npm run dev`, lalu eksekusi E2E-01 s.d. E2E-15 di browser desktop (1280px) dan ponsel (360px/320px), termasuk state error/retry dan filter URL.
4. Uji keyboard-only: Tab dari awal halaman melewati skip link, pilih marker/daftar, buka/tutup bottom sheet/legenda/inspector dengan Escape dan pastikan fokus kembali, isi checklist, kirim, moderasi.
5. Uji login/logout lewat form browser dan pastikan pesan error password salah/email tak dikenal tidak membocorkan informasi.
6. Setelah lolos, baru ajukan permintaan izin push/deploy; lanjutkan E2E-16 di URL Vercel.
