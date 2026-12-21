# Impor OpenStreetMap (P1) — Cakupan 38 Provinsi Indonesia

Status per 21 Desember 2026: **pengambilan dan impor OpenStreetMap untuk 38 provinsi selesai di PostgreSQL lokal**. Database produksi, Vercel, dan branch remote belum disentuh; perubahan P1 masih belum di-commit/di-push. Verifikasi browser/manual dan pembacaan layar belum dijalankan.

## Cakupan data

- **Arsip per provinsi:** `docs/osm/provinces/<slug>.csv` + `<slug>.meta.json` untuk 38 provinsi (27,7 MB CSV + 195 KB manifest). Setiap manifest mencatat relation ID OSM, bbox, endpoint Overpass, snapshot, hitungan elemen/kandidat/baris, dan alasan skip.
- **Preset wilayah:** `scripts/osm-regions.ts` memuat 38 `PROVINCE_PRESETS` dengan relation ID dan bounds relasi OSM `boundary=administrative`, `admin_level=4` (snapshot preset `2026-12-21T08:40:20Z`) serta `INDONESIA_BBOX`.
- **Sumber:** OpenStreetMap via Overpass API (`https://overpass.openstreetmap.fr/api/interpreter`), lisensi ODbL 1.0, atribusi © OpenStreetMap contributors. Query per kategori memakai area `3600000000 + relationId`.
- **Snapshot:** per provinsi/kategori berkisar `2026-12-21T08:46:21Z` s.d. `2026-12-21T08:54:19Z` (lihat manifest masing-masing; ini tanggal snapshot OSM, bukan klaim kunjungan lapangan).
- **Pilot historis:** `docs/osm/jakarta-barat.csv` dan manifestnya (100 baris, snapshot `2026-12-21T07:42:01Z`) dipertahankan sebagai arsip pilot. Ke-100 baris pilot sudah di-backfill identitas OSM-nya dan sekarang tercakup di `docs/osm/provinces/dki-jakarta.csv`; tidak ada duplikat pilot di database.

## Hasil fetch dan impor

Agregat 38 manifest:

- 232.925 elemen OSM mentah → 175.520 kandidat valid/terpilih → **175.489 `Place` unik** di database.
- Selisih 31 baris berasal dari 31 elemen OSM yang muncul di dua relasi provinsi berbatasan (mis. Banten–Jawa Barat, Banten–DKI Jakarta, DKI Jakarta–Jawa Barat, DI Yogyakarta–Jawa Tengah). Importer menyimpan satu baris per identitas `(osmType, osmId)`; provinsi yang diimpor terakhir memperbarui `provinceSlug` elemen tersebut. Karena itu jumlah baris CSV (175.520) tidak sama dengan jumlah `Place` unik (175.489).
- Alasan skip pada manifest: 56.440 tanpa `name`, 766 layanan non-publik, 158 elemen duplikat dalam satu query, 32 nama di luar rentang, 9 baris tidak valid.
- Seluruh 175.489 baris database berstatus `APPROVED`, `source=OSM`, memiliki identitas/provenance/koordinat valid dalam wilayah Indonesia, dan tersebar di 38 `provinceSlug`.
- `PlaceScore=0`, `Submission=0`, `SubmissionAnswer=0`, `User=2` (baseline akun lokal tidak berubah). Tidak ada skor/submission dibuat untuk data OSM.

### Per kategori

| Kategori | `Place` unik |
|---|---:|
| `tempat-ibadah` | 58.096 |
| `kampus` | 48.645 |
| `kantor-layanan` | 27.655 |
| `stasiun` | 13.487 |
| `rumah-sakit` | 12.333 |
| `pusat-belanja` | 9.063 |
| `perpustakaan` | 732 |
| `taman` | 5.478 |
| **Total** | **175.489** |

### Per provinsi (`provinceSlug` di database)

| Provinsi | Slug | `Place` unik |
|---|---|---:|
| Jawa Tengah | `jawa-tengah` | 25.024 |
| Jawa Barat | `jawa-barat` | 21.696 |
| Jawa Timur | `jawa-timur` | 21.190 |
| DKI Jakarta | `dki-jakarta` | 20.129 |
| Sulawesi Selatan | `sulawesi-selatan` | 9.990 |
| Nusa Tenggara Barat | `nusa-tenggara-barat` | 6.755 |
| Daerah Istimewa Yogyakarta | `di-yogyakarta` | 5.806 |
| Kalimantan Timur | `kalimantan-timur` | 5.599 |
| Kalimantan Selatan | `kalimantan-selatan` | 5.054 |
| Banten | `banten` | 4.940 |
| Sulawesi Utara | `sulawesi-utara` | 4.429 |
| Nusa Tenggara Timur | `nusa-tenggara-timur` | 4.081 |
| Bali | `bali` | 3.958 |
| Riau | `riau` | 3.458 |
| Sumatera Utara | `sumatera-utara` | 3.372 |
| Aceh | `aceh` | 3.071 |
| Sumatera Barat | `sumatera-barat` | 2.643 |
| Jambi | `jambi` | 2.568 |
| Lampung | `lampung` | 2.348 |
| Kepulauan Riau | `kepulauan-riau` | 2.208 |
| Sumatera Selatan | `sumatera-selatan` | 2.169 |
| Sulawesi Tenggara | `sulawesi-tenggara` | 2.121 |
| Bengkulu | `bengkulu` | 2.037 |
| Kalimantan Tengah | `kalimantan-tengah` | 1.819 |
| Kalimantan Barat | `kalimantan-barat` | 1.423 |
| Maluku | `maluku` | 1.284 |
| Sulawesi Tengah | `sulawesi-tengah` | 1.088 |
| Kalimantan Utara | `kalimantan-utara` | 926 |
| Kepulauan Bangka Belitung | `kepulauan-bangka-belitung` | 772 |
| Papua Barat | `papua-barat` | 701 |
| Gorontalo | `gorontalo` | 617 |
| Maluku Utara | `maluku-utara` | 534 |
| Papua Barat Daya | `papua-barat-daya` | 518 |
| Sulawesi Barat | `sulawesi-barat` | 384 |
| Papua | `papua` | 272 |
| Papua Pegunungan | `papua-pegunungan` | 220 |
| Papua Selatan | `papua-selatan` | 155 |
| Papua Tengah | `papua-tengah` | 130 |
| **Total** | | **175.489** |

## Identitas, provenance, dan batch

Migrasi `prisma/migrations/20261221090000_osm_identity/migration.sql` menambahkan:

- Kolom `Place`: `osmType`, `osmId`, `osmSnapshotAt`, `provinceSlug`, `sourceUrl`, `verifiedBy`, `verifiedAt`.
- Unique index `Place_osmType_osmId_key` pada `(osmType, osmId)`, indeks filter kategori/status, index provinsi, dan index GIN trigram nama (`pg_trgm`) untuk pencarian nasional.
- Tabel `OsmImportBatch` untuk catatan per wilayah/snapshot: relation ID, snapshot, jumlah elemen/kandidat/baris, hitungan `created/updated/unchanged/backfilled`, `sourceFile`, `appliedAt`.

Provenance kini tersimpan di database, bukan hanya di arsip CSV:

- `sourceUrl` menunjuk elemen OSM asli (`https://www.openstreetmap.org/node|way|relation/<id>`); importer memvalidasi URL dan mengambil identitas dari situ.
- `verifiedBy` = `OpenStreetMap contributors (Overpass API)` dan `verifiedAt`/`osmSnapshotAt` = tanggal snapshot OSM. Ini provenance sumber, **bukan** klaim tim sudah mengunjungi lokasi atau approvals admin.
- Baris OSM baru dibuat `APPROVED` dengan `source=OSM`. Baris OSM lama tanpa identitas (pilot 100 baris) di-backfill dengan toleransi koordinat `1e-5`; bila identitas belum ada, identitas diisi tanpa duplikasi.
- Impor idempoten berdasarkan `(osmType, osmId)`; rerun tidak menambah duplikat. Data `FIELD` tetap tidak pernah ditimpa.
- `OsmImportBatch` berisi 39 catatan: pilot `jakarta-barat` + 38 provinsi. Batch DKI mencatat 100 baris pilot diperbarui menjadi identitas DKI; impor provinsi berikutnya memperbarui 31 elemen lintas batas.

Batasan yang tetap berlaku:

- Tidak ada `PlaceScore`, `Submission`, atau `SubmissionAnswer` untuk data OSM. UI menampilkan "Data belum tersedia" sampai ada checklist kontributor yang disetujui admin.
- `CREATE EXTENSION IF NOT EXISTS pg_trgm` membutuhkan izin ekstensi pada PostgreSQL terkelola; migrasi ini baru diterapkan di lokal dan belum diuji di produksi.
- Data OSM bisa salah tag atau tidak lengkap; kehadiran lokasi bukan penilaian aksesibilitas.

## Skala peta dan API publik

`GET /api/places` menerima:

- `profile` (`wheelchair|blind|deaf|elderly`), `q` (maks. 100 karakter; pencarian nama **nasional**, mengabaikan `bbox`), `category` (slug), `min_score` 0–100.
- `bbox=minLng,minLat,maxLng,maxLat` tervalidasi, `zoom` bilangan bulat 0–19.
- `limit` 1–500 (default 100), `page` 1–100000 (default 1), `pageSize` 1–100 (default 20).
- Respons `{ data, list, meta }`; `meta` berisi `profile`, `count`, `total`, `page`, `pageSize`, `hasMore`, `mode` (`clusters|markers|search`), `truncated`, `clusterMaxZoom` (`11`).

Mode peta:

- `zoom <= 11` dengan `bbox` tanpa `q`/`min_score` memakai clustering grid server-side (`step = 360 / 2^(zoom+1)` derajat). Sel berisi ≥2 tempat dikirim sebagai `{ kind:"cluster", id, lat, lng, count }`; sel berisi tepat 1 tempat diambil ulang dan dikirim sebagai marker individual yang bisa diklik.
- `zoom >= 12`, atau ada `q`/`min_score`, mengirim marker individual dibatasi `limit`; bila terpotong `meta.truncated=true`.
- Daftar selalu dipaginasi lewat `page`/`pageSize`; UI menyediakan tombol "Muat lebih banyak" dan pemberitahuan bila marker terpotong.
- Peta dimulai dengan fit bounds Indonesia, melaporkan `bbox`+`zoom` ke API (debounce), klik cluster memperbesar +2 level, hasil pencarian di-auto-fit, dan klik marker memilih lokasi.
- Query cluster memaksa *custom plan* PostgreSQL (`SET LOCAL plan_cache_mode = force_custom_plan` dalam transaksi) karena generic plan memilih index scan + sort disk (~260 ms) alih-alih seq scan + hash aggregate (~100 ms).

Pengukuran lokal build produksi (`next start` + PostgreSQL lokal, 21 Desember 2026, median setelah pemanasan; bukan SLA):

| Pemeriksaan | Hasil |
|---|---:|
| Cluster nasional `zoom=5`, `limit=250` | ~146 ms (26 data: 25 cluster + 1 marker) |
| Cluster nasional `zoom=8`/`11`, `limit=250` | ~139 ms / ~145 ms |
| Viewport DKI `zoom=11` cluster | ~29 ms |
| Marker DKI `zoom=12`, `limit=250` | ~21 ms (`truncated=true`) |
| Pencarian `q=masjid` halaman 1 dan 2 | ~76–78 ms per halaman; total 32.288 |
| Kategori `rumah-sakit` nasional `zoom=9` | ~22 ms |
| Papua Barat `zoom=11` (area jarang) | ~16 ms |
| Daftar halaman dalam (page 4.000) | ~78 ms |
| `/map`, `/`, `/places/[id]` | ~15 ms, ~10 ms, ~11 ms |
| Respons `GET /map` 200 + header `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` | lulus lokal; tanpa `X-Powered-By` |

## Perintah

```bash
# Ambil seluruh 38 provinsi (cache mentah di .cache/osm/, arsip CSV + manifest di docs/osm/provinces/)
npm run db:fetch-osm-national -- --all

# Ambil sebagian provinsi (cache dipakai ulang; --refresh untuk mengambil ulang)
npm run db:fetch-osm-national -- --province dki-jakarta,jawa-barat

# Dry-run validasi importer (tidak menulis database)
npm run db:import-seed -- --file docs/osm/provinces/dki-jakarta.csv --meta docs/osm/provinces/dki-jakarta.meta.json

# Terapkan ke database lokal
npm run db:import-seed -- --file docs/osm/provinces/dki-jakarta.csv --meta docs/osm/provinces/dki-jakarta.meta.json --apply
```

Opsi `db:fetch-osm-national`: `--all`, `--province <slug,...>`, `--max-places`, `--max-per-category`, `--out-dir`, `--cache-dir`, `--timeout`, `--retries`, `--sleep-ms`, `--endpoint`, `--refresh`, `--fail-fast`, `--help`. Tanpa `--meta`, importer tetap memvalidasi/mengimpor CSV tetapi tidak mencatat `OsmImportBatch`; sertakan `--meta` untuk batch resmi.

Pilot masih dapat diambil ulang dengan `npm run db:fetch-osm -- --region jakarta-barat` (arsip pilot di root `docs/osm/`); cakupan nasional memakai skrip provinsi di atas.

## Menambah atau memperbarui wilayah

1. Perbarui preset provinsi (slug, nama, relation ID OSM, bbox, iso) di `scripts/osm-regions.ts` bila wilayah berubah.
2. Jalankan `npm run db:fetch-osm-national -- --province <slug>`; periksa manifest dan sampel `source_url`.
3. Dry-run importer dengan `--meta`, lalu `--apply` hanya ke database lokal yang dituju.
4. Impor idempoten: aman dijalankan ulang per provinsi. Jalankan satu proses pada satu waktu; data `FIELD` tidak ditimpa dan konflik non-OSM membatalkan sebelum penulisan. Untuk database produksi, minta persetujuan eksplisit pemilik proyek dan pastikan migrasi `pg_trgm` diizinkan.
