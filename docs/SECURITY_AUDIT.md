# Audit Keamanan — AksesKu (H7)

Tanggal: 20–21 Desember 2026  
Metode: review kode manual pada proxy/auth, Server Actions, Route Handlers, service submission/moderasi/query, skema Prisma, dan pemeriksaan `.gitignore`; ditambah unit test regresi, pengujian transaksi/race pada PostgreSQL lokal dengan data sementara yang dibersihkan, serta pengujian HTTP/Auth.js lokal. Tidak ada penetration test dinamis, DAST, akses ke environment produksi, atau `npm audit` pada sesi ini.

## Ringkasan

- Tidak ditemukan secret atau file `.env` yang terlacak git (`.env*` di-ignore, kecuali `.env.example`).
- Otorisasi server-side ada di setiap lapisan: `src/proxy.ts` (pengganti `middleware.ts` Next.js 16) hanya lapis pertama; Server Action dan halaman admin tetap memanggil `requireUser()` / `requireRole("ADMIN")`; query publik memfilter `status: APPROVED`.
- Validasi Zod dipakai pada payload registrasi, proposal tempat, checklist, moderasi, dan query `GET /api/places` (termasuk batas `limit` 1–500, `zoom` 0–19, `page`, `pageSize`, dan format `bbox`).
- Respons error publik memakai pesan generik; detail error hanya dicatat di log server.
- Data fiktif demo (`public/mock/places.json`, `db:seed:demo`) dipisahkan dari API/impor terverifikasi dan diberi label simulasi.

## Temuan dan perbaikan

| # | Temuan | Dampak | Tindakan / bukti |
|---|---|---|---|
| 1 | **Escaping HTML marker peta**: `buildPinHtml` menyisipkan input pengguna (`place.name`) ke HTML `DivIcon` Leaflet | Potensi injeksi HTML bila karakter khusus tidak di-escape | `escapeHtml` meng-escape `& < > " '` (`src/components/map/pin-html.ts`), diuji `tests/map-pin-security.test.ts`. **Koreksi laporan:** escaping tambahan adalah hardening yang valid (defense-in-depth untuk atribut/HTML Leaflet); laporan awal yang menyebut bypass terverifikasi terlalu kuat dan tidak membuktikan payload dapat dieksekusi. Tidak ada bukti eksploitasi; hardening tetap dipertahankan. |
| 2 | **PlaceScore basi saat revisi**: submit checklist baru mengubah submission `APPROVED` lama menjadi `SUPERSEDED`, tetapi skor tidak dihitung ulang | Skor publik tetap memasukkan kontribusi yang sudah digantikan | Hitung ulang dalam transaksi yang sama setelah supersede (`src/server/submissions/service.ts`); diuji unit + live DB lokal (`tests/supersede-recalculation.test.ts`). |
| 3 | **Ketidakkonsistenan skor/label**: tampilan `Math.round` bisa menunjukkan 80 untuk skor 79,99 yang berlabel "Cukup aksesibel" | Informasi menyesatkan pengguna | `toDisplayScore` floor setelah pembulatan 2 desimal; test `tests/display-score.test.ts`, `tests/map-pin-security.test.ts`. |
| 4 | **User enumeration via timing login**: email tidak dikenal langsung mengembalikan `null` tanpa bcrypt | Penebakan email terdaftar dari waktu respons | Verifikasi bcrypt dummy (cost 12) saat user tidak ada (`src/auth.ts`); login email tak dikenal via HTTP lokal gagal tanpa sesi. |
| 5 | **Race condition registrasi**: dua permintaan email sama dapat lolos cek `findUnique`, lalu `P2002` tampil sebagai `INTERNAL_ERROR` | Pesan error salah / pengalaman buruk | Action menangkap `P2002` struktural dan mengembalikan `CONFLICT` (`src/actions/auth.ts`); unit test + uji race langsung action/DB lokal dengan dua registrasi bersamaan menghasilkan satu sukses dan satu `CONFLICT`. |
| 6 | **Batas bcrypt 72 byte**: password 73–128 karakter diterima, padahal bcrypt hanya membaca 72 byte pertama | Dua password berbeda dapat dianggap sama | Validasi 8–128 karakter **dan** ≤ 72 byte UTF-8 di `registerUserSchema`; dipakai juga oleh seed admin; test `tests/register-validation.test.ts`. |
| 7 | **Header keamanan minim**: `X-Powered-By` aktif, tidak ada `nosniff`/`X-Frame-Options`/`Referrer-Policy`/`Permissions-Policy` | Clickjacking, MIME sniffing, kebocoran referrer | Ditambahkan di `next.config.ts`; `poweredByHeader: false`; diverifikasi lewat HTTP lokal. |
| 8 | **Deprecation `middleware.ts`** di Next.js 16 | Peringatan build / risiko migrasi | Dipindahkan ke `src/proxy.ts`; build lulus. |
| 9 | **FR-09 belum atomik/terlindungi di DB**: dua submit bersamaan dapat membuat dua submission aktif untuk user+place sama | Dua penilaian aktif bersaing / skor ambigu | Semua mutasi submission/moderasi mengunci baris `Place` (`SELECT ... FOR UPDATE`) lalu baca ulang status; revisi memakai `supersededCount`; migrasi `20261221050000_submission_active_unique` membuat partial unique index `Submission_userId_placeId_active_key` untuk `PENDING`/`APPROVED`. Diverifikasi di PostgreSQL lokal: indeks ada, create aktif kedua ditolak `P2002`, dua submit/approve bersamaan terserialisasi dan dibersihkan ke baseline. |
| 10 | **Race moderasi/status basi**: approve/reject bisa membaca status lama di antara validasi dan update; update status `Place` tidak bersyarat | Transisi ganda, hitung ulang ganda, atau hasil tidak idempoten | Transaksi moderasi mengunci `Place`, membaca ulang submission, dan mengembalikan outcome bertipe (`not_found`/`superseded`/`alreadyApproved`/`alreadyRejected`); `updatePlaceStatus` memakai `updateMany` bersyarat. Unit test (`tests/moderation-transaction.test.ts`) + live DB lokal (approve ganda/race, reject, place transisi) lulus. |
| 11 | **Impor dapat menimpa data `FIELD` dan provenance tidak tersimpan di DB** | Data pengguna tertimpa / klaim provenance berlebihan | Importer memeriksa maks. 2 kandidat `(name, categoryId)`; lebih dari satu kandidat, sumber berbeda, atau data `FIELD` yang berbeda membatalkan seluruh transaksi; `FIELD` identik dihitung `unchanged`. `source_url`/`verified_by`/`verified_at` divalidasi ketat dan **hanya** diarsipkan di CSV/log karena `Place` belum punya kolomnya. Unit test `tests/seed-import-apply.test.ts` + `tests/seed-import-validation.test.ts`; batasan didokumentasikan di `docs/DEPLOY.md`. |
| 12 | **Host Auth.js di local/self-hosted**: `next start` tanpa env tambahan memicu `UntrustedHost` | Login/sesi gagal di lokal | `src/auth.config.ts` menyetel `trustHost: true` sehingga build final berjalan di HTTP/Auth.js lokal tanpa `AUTH_TRUST_HOST`; `AUTH_URL` produksi disarankan; hanya deploy di belakang Vercel/reverse proxy yang menetapkan Host. Diverifikasi pada build final dengan HTTP/Auth.js lokal tanpa variabel tambahan (csrf/login/sesi/RBAC/logout lulus). |

## Risiko residual (belum diperbaiki)

1. **Rate limit login dan API publik belum ada di aplikasi.** Submit checklist dan proposal tempat memiliki rate limit berbasis hitungan DB, tetapi login (`authorize`) dan `GET /api/places` belum. Mitigasi: aktifkan Vercel WAF/rate limit platform atau tambahkan penyimpanan bersama (Redis/Upstash) sebelum produksi publik ramai.
2. **CSP belum diatur.** Tidak ada Content-Security-Policy; menambahkannya memerlukan pengujian inline script Next.js/Leaflet secara manual. Disarankan CSP report-only terlebih dahulu.
3. **HSTS bergantung pada Vercel.** Pastikan header `Strict-Transport-Security` ada di respons domain produksi saat smoke test.
4. **Halaman login belum memiliki lockout/verifikasi email/pemulihan password** (di luar cakupan P0 saat ini; catat sebagai batasan).
5. **Unique constraint `(name, categoryId)` belum ada untuk baris non-OSM** (elemen OSM sudah unik lewat `(osmType, osmId)`); importer memitigasi dengan validasi CSV, batas 2 kandidat non-OSM, pemeriksaan konflik sebelum penulisan, dan data `FIELD` tidak pernah ditimpa. Jalankan impor sebagai langkah tunggal, bukan paralel; bila error tulis terjadi di tengah batch, jalankan ulang (idempoten untuk OSM). Migrasi `20261221090000_osm_identity` sudah menyimpan provenance (`sourceUrl`, `verifiedBy`, `verifiedAt`, `osmSnapshotAt`, `provinceSlug`) di `Place` dan membuat `OsmImportBatch`; `CREATE EXTENSION pg_trgm` membutuhkan izin pada database produksi.
6. **`trustHost: true`** berarti aplikasi memercayai header `Host`; aman di Vercel/reverse proxy yang menetapkan Host, tetapi jangan mengekspos server langsung tanpa proxy tepercaya dan set `AUTH_URL` produksi.
7. **`npm run build` di Windows lokal** dapat gagal saat `prisma generate` terkena `EPERM` karena DLL query engine terkunci proses lain; `npx next build` adalah verifikasi build yang berhasil di lingkungan ini. Ini masalah lingkungan, bukan temuan keamanan.
8. **`npm audit` belum dijalankan** pada sesi ini.

## Verifikasi

- `npm run typecheck` — lulus.
- `npm run lint` — lulus.
- `npm test` — 15 file, 87 test lulus (lihat `tests/`).
- `npx next build` — lulus (kompilasi + typecheck + seluruh route + Proxy).
- PostgreSQL lokal: `npx prisma migrate deploy` menerapkan 2 migrasi; indeks `Submission_userId_placeId_active_key` terkonfirmasi; uji transisi/race/registrasi live lulus dan data sementara dibersihkan kembali ke baseline.
- HTTP/Auth.js lokal (`next start`): landing/API publik/header keamanan, redirect tamu, login benar/salah/email tak dikenal, RBAC `/admin` 403, `/places/new` & `/me/submissions` 200, detail hilang 404, logout menghapus sesi — lulus dengan akun sementara yang dibersihkan.
- `npm run db:import-seed` — menolak CSV header-only dengan exit code 1 (sesuai harapan).
- Pembaruan 21 Desember 2026 (P1 OSM lokal): `npm run typecheck`/`npm run lint` lulus; `npm test` 17 file/122 test lulus; `npx next build` lulus; 3 migrasi lokal diterapkan; impor 38 provinsi menghasilkan 175.489 `Place` unik `APPROVED`/`OSM` tanpa skor/submission; HTTP build produksi lokal untuk `/map`, API cluster/pencarian/paginasi, detail OSM, dan validasi 400 lulus. Temuan rate limit login/API publik, CSP, lockout login, `trustHost`, dan `npm audit` di atas masih terbuka.
- **Belum dijalankan:** pengujian browser/SR/axe/kontras/zoom 200%/320px, impor ke database produksi, smoke test produksi, dan `npm audit`.

## Rekomendasi sebelum deploy publik

- Tambahkan rate limit pada login dan endpoint publik (atau aktifkan proteksi platform).
- Uji header respons produksi (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS) setelah deploy.
- Pastikan `AUTH_URL` produksi benar dan server hanya diakses lewat Vercel/reverse proxy.
- Jalankan `npm audit` dan tinjau ulang setelah dependensi diperbarui.
