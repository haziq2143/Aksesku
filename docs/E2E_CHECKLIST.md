# Checklist E2E — AksesKu (H7/H8)

Tanggal verifikasi: 20–21 Desember 2026  
Lingkungan: Windows 11, Node.js lokal, branch `feat/p1-osm-import` (diturunkan dari `feat/h7-h8-hardening-a11y`; belum di-merge ke `main`).

Cakupan: alur P0 (peta → detail → kontribusi → moderasi → skor), kesiapan deploy, dan impor OpenStreetMap P1 untuk 38 provinsi Indonesia (175.489 tempat unik di database lokal).

> **Kejujuran status:** sesi ini memverifikasi logika lewat unit/integration test, typecheck, lint, build produksi, **PostgreSQL lokal live** (transaksi/race dengan data sementara yang dibersihkan), **HTTP/Auth.js lokal**, **HTTP build produksi lokal (`next start`)** untuk API peta/pencarian/paginasi, dan **impor OSM nyata 38 provinsi (175.489 `Place` unik) ke PostgreSQL lokal**. **Belum ada pengujian browser nyata (Playwright/manual), screen reader, axe/kontras, zoom 200%, lebar 320px, verifikasi visual data OSM di peta, impor ke database produksi, atau smoke test terhadap deployment Vercel/produksi.** Item tersebut tidak boleh dilaporkan sebagai lulus.

## Ringkasan verifikasi

| Pemeriksaan | Status | Bukti |
|---|---|---|
| `npm run typecheck` | Lulus | `tsc --noEmit` tanpa error |
| `npm run lint` | Lulus | `eslint` tanpa error |
| `npm test` | Lulus | 17 file, 122 test (termasuk `tests/osm-fetch-validation.test.ts`, `tests/osm-national-fetch.test.ts`, `tests/places-api.test.ts`; lihat `tests/`) |
| `npx next build` | Lulus | Kompilasi + typecheck + seluruh route + Proxy pada build final; `npm run build` lokal dapat terkena `EPERM` saat `prisma generate` (lihat catatan) |
| `npx prisma migrate deploy` (lokal) | Lulus | 3 migrasi diterapkan (`init`, `submission_active_unique`, `osm_identity`); indeks parsial `Submission_userId_placeId_active_key`, `Place_osmType_osmId_key`, `Place_name_trgm_idx`, dan tabel `OsmImportBatch` terkonfirmasi |
| Uji live DB lokal | Lulus | Registrasi/duplikat/race, submit + revisi PENDING/APPROVED, hitung ulang skor, partial unique index `P2002`, approve/reject idempoten/race, transisi Place; data sementara dihapus; baseline setelah impor OSM nasional: `places=175489 (OSM/APPROVED, 38 provinceSlug), submissions=0, submissionAnswers=0, scores=0, users=2, osmImportBatch=39` |
| HTTP/Auth.js lokal | Lulus | Landing/header/API publik, redirect tamu (termasuk contribute), login benar/salah/email tak dikenal, sesi role/id, `/admin` 403 kontributor, `/places/new` & `/me/submissions` 200, detail hilang 404, logout; akun sementara dihapus |
| HTTP build produksi lokal (`next start`) | Lulus (lokal) | `/map` 200, detail OSM 200 memuat label sumber + "Data belum tersedia"; API cluster nasional z5/z8/z11 ~146/139/145 ms; pencarian `q=masjid` total 32.288 (~78 ms, halaman 1/2 berbeda); marker DKI z12 `limit=250` `truncated=true`; `bbox` invalid/`limit=0`/`limit=501` → 400 `VALIDATION_ERROR`; header keamanan ada, tanpa `X-Powered-By`; render browser **Belum diuji** |
| `npm run db:import-seed` | Lulus (perilaku negatif) | CSV header-only ditolak dengan pesan jelas; exit code 1 |
| `npm run db:fetch-osm` + impor pilot Jakarta Barat | Lulus (lokal, arsip historis) | Overpass area 3607626001, snapshot `2026-12-21T07:42:01Z`: 4115 elemen → 3150 kandidat valid → 100 baris CSV + manifest; dry-run 100 valid; `--apply` 100 dibuat (`APPROVED`, `OSM`), 0 skor/submission baru; ke-100 baris kini beridentitas OSM dan tercakup batch `dki-jakarta` |
| `npm run db:fetch-osm-national -- --all` + impor 38 provinsi | Lulus (lokal) | 38 provinsi berhasil, 0 gagal; 232.925 elemen mentah → 175.520 baris CSV + 38 manifest (`docs/osm/provinces/`); impor lokal 175.489 `Place` unik `APPROVED`/`OSM` (31 elemen lintas batas dideduplikasi via `(osmType, osmId)`), 38 `provinceSlug`, 39 `OsmImportBatch`, 0 skor/submission |
| Impor 15–20 lokasi manual `docs/seed-locations.csv` | **Tertunda** | `docs/seed-locations.csv` masih header-only; data OSM memakai `docs/osm/provinces/<slug>.csv` (pilot di `docs/osm/jakarta-barat.csv`) |
| Browser/manual & aksesibilitas | **Belum diuji** | Lihat `docs/A11Y_CHECKLIST.md`; tidak ada Playwright/Cypress di repo |

## Alur E2E P0

Status yang dipakai: `Otomatis lulus` = unit/integration test lulus; `Live lokal lulus` = dijalankan terhadap PostgreSQL/HTTP lokal dan data sementara dibersihkan; `Kode ditinjau` = sudah dibaca/diperbaiki tetapi belum dijalankan di browser; `Belum diuji` = belum ada bukti; `Tertunda` = terblokir data/akses.

| ID | Alur | Hasil yang diharapkan | Status / bukti |
|---|---|---|---|
| E2E-01 | Buka `/` (landing) | Landing tampil dengan label "Data contoh (simulasi)", kategori nyata, CTA ke `/map?profile=&category=`; tidak ada tautan `/places/contoh-*` | HTTP lokal 200 + label/tidak ada tautan lama dicek; visual/browser **Belum diuji** |
| E2E-02 | Buka `/map` | Peta Leaflet memuat tile OSM dengan atribusi; tampilan awal Indonesia; cluster bernomor saat zoom jauh, marker individual saat zoom dekat, daftar alternatif teks, state memuat/kosong/error + retry, tanpa auto-pilih lokasi | HTTP lokal `/map` 200 + API cluster/marker/build produksi lokal terverifikasi; `tests/places-api.test.ts`, `tests/map-pin-security.test.ts` lulus; render Leaflet/klik marker **Belum diuji** di browser |
| E2E-03 | Filter profil di `/map` | Skor, label, urutan, marker berubah untuk 4 profil; `ProfileSwitcher` radiogroup roving-tabindex + panah/Home/End; perubahan diumumkan | API `?profile=blind`/`wheelchair` HTTP lokal 200 (data OSM tetap `score=null` tanpa checklist); kode + unit ditinjau; browser/SR **Belum diuji** |
| E2E-04 | Cari/filter kategori di `/map` | Query `q` (nasional, abaikan bbox), `category`, `bbox`, `min_score`, `zoom` 0–19, `limit` 1–500, `page`, `pageSize` 1–100 tervalidasi Zod; `bbox` invalid/limit di luar batas → 400; URL `?profile=&category=` tersinkron; filter kategori/reset tersedia di mobile; "Muat lebih banyak" dan notice `truncated` | HTTP build produksi lokal: `bbox` invalid/`limit=0`/`limit=501` → 400 `VALIDATION_ERROR`; `q=masjid` 200 total 32.288, halaman 1/2 berbeda; `tests/places-api.test.ts` lulus; interaksi UI **Belum diuji** |
| E2E-05 | Pilih lokasi → `/places/[id]` | Detail menampilkan skor per profil, kategori A–F (termasuk `answered_count`/`total_count`), item bermasalah, kontributor, kelengkapan, tanggal, sumber data; non-APPROVED tersembunyi | `tests/place-detail.test.ts` lulus; HTTP detail tidak ada → 404; HTTP build produksi lokal detail OSM 200 memuat "Sumber data: OpenStreetMap (impor OSM)" + "Data belum tersedia"; UI browser **Belum diuji** |
| E2E-06 | Registrasi akun | Email unik (duplikat/race `P2002` → `CONFLICT`), password 8–128 karakter dan ≤72 byte, akun `CONTRIBUTOR` | Unit test + live lokal: action membuat akun, duplikat `CONFLICT`, dua request email sama bersamaan → satu sukses satu `CONFLICT`; submit form di browser **Belum diuji** |
| E2E-07 | Login/logout | Kredensial salah dan email tak dikenal ditolak tanpa sesi; email tak dikenal tetap bcrypt dummy; sesi membawa id/role; logout menghapus sesi | Live HTTP/Auth.js lokal lulus (salah, tak dikenal, benar, role `CONTRIBUTOR`, logout); UI form browser **Belum diuji** |
| E2E-08 | Ajukan lokasi baru `/places/new` | Hanya user login; Zod validasi; kategori aktif; rate limit proposal; status `PENDING`, `source=FIELD`, `createdById` session | Unit `tests/submissions.test.ts` lulus; HTTP `/places/new` 200 untuk kontributor; action live/browser **Belum diuji** |
| E2E-09 | Kirim checklist `/places/[id]/contribute` | Hanya user login; 17 kriteria aktif; minimal 1 non-`unknown`; submission aktif lama `SUPERSEDED`; response `supersededCount`; skor dihitung ulang bila ada APPROVED yang digantikan | Unit + live DB lokal lulus (submit PENDING, revisi PENDING → 1 aktif, pesan revisi); UI browser **Belum diuji** |
| E2E-10 | Revisi setelah ada kontribusi `APPROVED` | Submission lama `SUPERSEDED` dan `PlaceScore` langsung dihitung ulang dalam transaksi yang sama; skor kosong (4 baris `null`) sampai revisi disetujui | Unit + live DB lokal lulus (approve → 4 skor non-null; revisi → 4 skor `null`, completeness 0, contributor 0) |
| E2E-11 | Moderasi admin `/admin` | Non-admin → 403; tamu → redirect login; approve/reject submission & place bersyarat, idempoten, aman race; approve menghitung ulang skor | Live DB lokal (approve/reject/idempoten/race, place transition) + unit `moderation-transaction.test.ts` lulus; HTTP guest redirect & kontributor 403 lulus; login admin + klik UI **Belum diuji** |
| E2E-12 | Skor setelah moderasi | `/api/places` dan `/places/[id]` menampilkan skor baru; tidak ada skor tanpa APPROVED; label/angka konsisten (`toDisplayScore`) | Live DB lokal jumlah/nilai `PlaceScore` lulus; unit `score-service`, `place-detail`, `display-score` lulus; render browser **Belum diuji** |
| E2E-13 | RBAC halaman & API | `src/proxy.ts` mengalihkan tamu dari `/places/new`, `/me*`, `/places/:id/contribute`; `/admin` khusus admin; Server Action tetap memeriksa `requireUser`/`requireRole` | HTTP lokal: tamu redirect `/admin`, `/places/new`, `/me/submissions`, `/places/:id/contribute`; kontributor 403 `/admin`, 200 `/places/new` & `/me/submissions`; UI browser **Belum diuji** |
| E2E-14 | API publik `/api/places`, `/api/categories`, `/api/criteria` | Hanya tempat `APPROVED`; respons `{ data, list, meta }`; clustering untuk zoom ≤11, marker individual dibatasi `limit` + flag `truncated`, daftar terpaginasi; pencarian nasional; data kosong jujur; error validasi 400 konsisten; kategori & 17 kriteria termuat | HTTP build produksi lokal: bbox Indonesia z5/z8/z11 → 200 `meta.total=175489` (clusters), `q=masjid` → 200 `total=32288` dengan `truncated=true` untuk marker, DKI z12 `mode=markers` `truncated=true`, `bbox` invalid/`limit` salah → 400 `VALIDATION_ERROR`, `/map` 200, `/api/categories` 8 data, `/api/criteria` `{ categories, answers }` termuat; `tests/places-api.test.ts` lulus |
| E2E-15 | Impor lokasi terverifikasi/OSM | Validasi `source_url`/`verified_by`/`verified_at`, data contoh ditolak; FIELD tidak pernah ditimpa; konflik/multi-match non-OSM membatalkan sebelum penulisan; identitas OSM `(osmType, osmId)` idempoten; provenance tersimpan di `Place` + `OsmImportBatch`; tanpa PlaceScore | Unit lulus; pilot Jakarta Barat dan 38 provinsi diimpor ke DB lokal (175.489 `Place` unik `APPROVED`/`OSM`, 39 batch, 0 skor/submission); impor manual `docs/seed-locations.csv` dan impor produksi **belum dilakukan** |
| E2E-16 | Smoke test produksi Vercel | `/`, `/map`, detail, login, kontribusi, admin berjalan di domain produksi dengan PostgreSQL terkelola | **Tertunda** — menunggu persetujuan push/deploy, target, dan akses environment |

## Yang belum dicakup otomatis

- Belum ada Playwright/Cypress di repositori; seluruh interaksi browser (klik marker, bottom sheet mobile, keyboard, fokus, zoom 200%, lebar 320px) belum diuji mesin/manual.
- Data OSM nasional 38 provinsi (175.489 `Place` unik) sudah diimpor ke database lokal; data tersebut belum diverifikasi visual di browser dan belum masuk produksi. `docs/seed-locations.csv` masih header-only; jangan memakai `prisma/seed-demo-places.ts` (10 tempat fiktif) atau `public/mock/places.json` sebagai data produksi/terverifikasi.
- Belum ada merge ke `main` atau deploy Vercel; branch H7/H8 sudah di-push sebelumnya, sedangkan branch `feat/p1-osm-import` dengan seluruh perubahan P1 OSM nasional ini belum di-commit/di-push. Database produksi belum disentuh.
- Pemeriksaan aksesibilitas dengan screen reader/axe/kontras nyata belum dijalankan (lihat `docs/A11Y_CHECKLIST.md`).

## Prosedur manual sebelum rilis

1. Siapkan database PostgreSQL lokal/preview, isi `.env` lokal (jangan pernah commit atau tempel nilainya ke chat).
2. Jalankan `npx prisma migrate deploy`, `npm run db:seed`, lalu untuk OSM lokal gunakan arsip `docs/osm/provinces/<slug>.csv` + `<slug>.meta.json` (atau `npm run db:fetch-osm-national -- --all`) dengan dry-run/`--apply` per provinsi; untuk impor manual pakai `docs/seed-locations.csv` setelah berisi data terverifikasi.
3. Jalankan `npm run dev`, lalu eksekusi E2E-01 s.d. E2E-15 di browser desktop (1280px) dan ponsel (360px/320px), termasuk state error/retry dan filter URL.
4. Uji keyboard-only: Tab dari awal halaman melewati skip link, pilih marker/daftar, buka/tutup bottom sheet/legenda/inspector dengan Escape dan pastikan fokus kembali, isi checklist, kirim, moderasi.
5. Uji login/logout lewat form browser dan pastikan pesan error password salah/email tak dikenal tidak membocorkan informasi.
6. Setelah lolos, baru ajukan permintaan izin push/deploy; lanjutkan E2E-16 di URL Vercel.
