# Sistem Perhitungan Skor Aksesibilitas AksesKu

> **Transparansi dan batasan (wajib):** Skor AksesKu adalah hasil agregasi checklist terstandar (17 kriteria `A1-F2`) yang dikirim kontributor dan dimoderasi admin. **Skor AksesKu bukan sertifikasi resmi bangunan, bukan audit teknis, dan bukan penilaian pemerintah.** Seluruh skor selalu disertai rincian kategori, item bermasalah, jumlah kontributor, persentase kelengkapan data, dan tanggal pembaruan.

**Sumber kebenaran di repositori:**
- Konstanta angka, multiplier, ambang label, dan token warna: `src/config/scoring.ts`
- Modul perhitungan murni (tanpa Prisma/UI): `src/server/score/ScoreService.ts`
- Orkestrasi hitung ulang dan persistensi database: `src/server/score/recalculatePlace.ts`
- Kontrak data dan aturan bisnis: `docs/CONTRACT.md` bagian 6
- Pengujian unit dan contoh hitung acuan: `tests/score-service.test.ts`

---

## 1. Daftar 6 Kategori dan 17 Kriteria (`A1-F2`)

Total bobot dasar seluruh kriteria aktif adalah **100**.

| Kode | Kategori | Kriteria | Bobot Dasar | Total Kategori |
|---|---|---|---:|---:|
| `A1` | A. Akses masuk | Jalur tanpa tangga atau ramp landai | 10 | **25** |
| `A2` | A. Akses masuk | Lebar pintu utama memadai | 6 | |
| `A3` | A. Akses masuk | Permukaan jalur rata dan tidak licin | 5 | |
| `A4` | A. Akses masuk | Pintu mudah dibuka | 4 | |
| `B1` | B. Pergerakan dalam bangunan | Lift atau layanan di lantai dasar | 10 | **20** |
| `B2` | B. Pergerakan dalam bangunan | Tombol lift taktil/braille atau pengumuman suara | 4 | |
| `B3` | B. Pergerakan dalam bangunan | Koridor lebar dan bebas hambatan | 6 | |
| `C1` | C. Toilet | Toilet aksesibel | 12 | **20** |
| `C2` | C. Toilet | Ruang putar kursi roda | 4 | |
| `C3` | C. Toilet | Pegangan/handrail | 4 | |
| `D1` | D. Navigasi dan informasi | Guiding block menerus | 8 | **20** |
| `D2` | D. Navigasi dan informasi | Penanda jelas, kontras, atau braille | 6 | |
| `D3` | D. Navigasi dan informasi | Informasi visual untuk layanan | 6 | |
| `E1` | E. Parkir dan drop-off | Parkir khusus disabilitas | 6 | **10** |
| `E2` | E. Parkir dan drop-off | Jalur parkir ke pintu aman dan landai | 4 | |
| `F1` | F. Layanan pendukung | Petugas siap membantu | 3 | **5** |
| `F2` | F. Layanan pendukung | Kursi roda pinjaman atau kursi tunggu | 2 | |
| | **Total** | **17 kriteria aktif** | **100** | **100** |

### Rasional pembagian bobot dasar
- **Akses masuk (25)** mendapat porsi terbesar karena menjadi gerbang utama: bila pengunjung tidak dapat masuk ke bangunan, fasilitas di dalam tidak dapat dimanfaatkan.
- **Pergerakan (20)**, **Toilet (20)**, dan **Navigasi dan informasi (20)** masing-masing merepresentasikan hambatan kritis selama berada di dalam fasilitas (mengakses ruang layanan, kebutuhan dasar toilet, serta orientasi/informasi bagi tunanetra dan tuli).
- **Parkir dan drop-off (10)** penting untuk kemudahan kedatangan awal, namun tidak selalu relevan bagi pengunjung yang datang berjalan kaki atau transportasi umum.
- **Layanan pendukung (5)** bersifat pelengkap untuk membantu saat fasilitas fisik belum sempurna.

> **Catatan verifikasi standar teknis:** Ukuran teknis spesifik (seperti lebar minimum pintu, kemiringan ramp, atau diameter ruang putar kursi roda) **perlu verifikasi** ke peraturan atau standar resmi yang berlaku (mis. regulasi aksesibilitas bangunan gedung nasional) sebelum dicantumkan sebagai angka klaim standar di proposal atau panduan lapangan formal.

---

## 2. Skala Jawaban Checklist

Setiap kriteria dipilih salah satu dari empat jawaban:

| Jawaban (UI) | Enum Prisma | Nilai API | Nilai Numerik | Perlakuan |
|---|---|---|---:|---|
| Ya | `YES` | `yes` | `1` | Masuk pembilang dan penyebut |
| Sebagian | `PARTIAL` | `partial` | `0.5` | Masuk pembilang dan penyebut |
| Tidak | `NO` | `no` | `0` | Masuk pembilang dan penyebut |
| Tidak tahu | `UNKNOWN` | `unknown` | `null` | **Dikeluarkan** dari pembilang dan penyebut |

Dengan mengeluarkan `UNKNOWN`, ketidaktahuan kontributor tidak dihukum sebagai `0` dan tidak mengerek skor secara palsu. Jika sebuah lokasi tidak memiliki jawaban valid pada seluruh 17 item, skor bernilai `null` (`Data belum tersedia`).

---

## 3. Konsensus per Item dan Bobot Kontributor

Hanya `Submission` berstatus **`APPROVED`** yang masuk perhitungan. Kontribusi `PENDING`, `REJECTED`, dan `SUPERSEDED` diabaikan.

Untuk setiap item yang memiliki minimal satu jawaban non-`UNKNOWN`:

```text
nilai_item = Σ(nilai_jawaban × bobot_kontributor) / Σ(bobot_kontributor)
```

### Status bobot kontributor pada MVP P0
Seluruh kontributor pada MVP P0 memiliki bobot **sama (`1.0`)**. Dua mekanisme lanjutan sudah disiapkan di `src/config/scoring.ts` (`SCORING_FLAGS`), namun **sengaja nonaktif** sampai alur dasar stabil dan diverifikasi:

| Parameter / Flag | Nilai Konfigurasi | Status MVP P0 |
|---|---|---|
| `default` | `1.0` | **Aktif** (semua kontributor) |
| `enableAdvancedContributorWeights` | `false` (`verifiedPhoto: 1.5`, `trustedOrAdmin: 2.0`, `minTrustLevel: 2`) | Nonaktif |
| `enableAgeDecay` | `false` (`ageDecayMonths: 12`, `ageDecayFactor: 0.5`) | Nonaktif |

---

## 4. Multiplier 4 Profil dan Aturan Override Khusus

Skor dihitung terpisah untuk 4 profil kebutuhan karena satu tempat yang ramah bagi satu kelompok bisa tetap menyulitkan kelompok lain.

### 4.1 Multiplier dasar per kategori

| Kategori | `WHEELCHAIR` (Kursi roda) | `BLIND` (Tunanetra) | `DEAF` (Tuli) | `ELDERLY` (Lansia) |
|---|---:|---:|---:|---:|
| `A` Akses masuk | `1.5` | `1.0` | `0.5` | `1.3` |
| `B` Pergerakan dalam bangunan | `1.5` | `1.0` | `0.5` | `1.3` |
| `C` Toilet | `1.5` | `0.7` | `0.3` | `1.3` |
| `D` Navigasi dan informasi | `0.3` | `2.0` | `2.0` | `0.8` |
| `E` Parkir dan drop-off | `1.3` | `0.5` | `0.3` | `1.0` |
| `F` Layanan pendukung | `1.0` | `1.5` | `1.5` | `1.0` |

### 4.2 Override item khusus (**mengganti** multiplier kategori)

Tiga item berikut memiliki pengaruh dominan terhadap profil tertentu. Sesuai `docs/CONTRACT.md` bagian 6.2 dan `getCriterionMultiplier()` di `src/config/scoring.ts`, nilai override **menggantikan (replace)** multiplier kategori, **bukan dikalikan**.

| Item | Kriteria | `WHEELCHAIR` | `BLIND` | `DEAF` | `ELDERLY` | Alasan |
|---|---|---:|---:|---:|---:|---|
| `B2` | Tombol lift taktil/braille atau pengumuman suara | `0.3` | `2.0` | `0.3` | `0.3` | Bobot utama tunanetra; profil lain `0.3` |
| `D1` | Guiding block menerus | `0.3` | `2.0` | `0.3` | `0.3` | Bobot utama tunanetra; profil lain `0.3` |
| `D3` | Informasi visual untuk layanan | `0.3` | `0.3` | `2.0` | `0.3` | Bobot utama tuli; profil lain `0.3` |

Seluruh **14 item lainnya** memakai multiplier kategori pada tabel bagian 4.1.

### Rasional multiplier profil
- **Kursi roda (`WHEELCHAIR`):** memprioritaskan akses fisik tanpa hambatan (`A`, `B`, `C` = `1.5`, `E` = `1.3`), sementara item khusus orientasi non-fisik (`D`, `B2`, `D1`, `D3`) ditekan ke `0.3`.
- **Tunanetra (`BLIND`):** memprioritaskan navigasi dan informasi taktil/suara (`D`, `B2`, `D1` = `2.0`) serta layanan pendamping (`F` = `1.5`).
- **Tuli (`DEAF`):** memprioritaskan informasi visual layanan (`D`, `D3` = `2.0`) dan layanan pendukung (`F` = `1.5`), sementara hambatan fisik seperti tangga/toilet tidak mendominasi skor.
- **Lansia (`ELDERLY`):** menekankan akses masuk, pergerakan, dan toilet yang aman (`A`, `B`, `C` = `1.3`), diikuti parkir dan layanan (`E`, `F` = `1.0`).

---

## 5. Rumus Skor Profil, Skor Kategori, dan Pembulatan Tampilan

### 5.1 Skor profil dan skor kategori
Hanya item yang memiliki data (minimal satu jawaban non-`UNKNOWN` pada submission `APPROVED`) yang masuk pembilang dan penyebut:

```text
bobot_efektif(item, p) = base_weight(item) × multiplier(item, p)

Skor_p = ( Σ [bobot_efektif(item, p) × nilai_item] / Σ [bobot_efektif(item, p)] ) × 100
```

Rumus yang sama diterapkan per kategori `A-F` (hanya menjumlahkan item di dalam kategori tersebut). Kategori tanpa item valid bernilai `null`.

### 5.2 Pembulatan 2 desimal (`roundScore`) vs angka bulat UI (`toDisplayScore`)
- **Penyimpanan dan penentuan label:** skor profil, skor kategori, dan `problem_items[].consensus_value` dibulatkan ke **2 desimal**:
  `roundScore(x) = Math.round(x * 100) / 100`
- **Angka bulat di antarmuka (`toDisplayScore`):** dibulatkan **ke bawah (`Math.floor`) setelah pembulatan 2 desimal**, lalu dijepit ke rentang `0..100`.
  - **Alasan:** mencegah ketidaksesuaian antara angka yang tampil dan label skor. Contohnya, skor `79.99` tetap tampil **`79`** bersama label **`Cukup aksesibel`**, bukan `"80"` yang bisa disalahartikan sebagai `"Sangat aksesibel"`.

---

## 6. Ambang Label Skor, Indikator Kualitas Data, dan Item Bermasalah

### 6.1 Ambang label dan token WCAG AA

Semua pasangan warna telah dirancang untuk kontras WCAG AA dan **wajib** selalu dipasangkan dengan bentuk ikon berbeda plus teks label (tidak pernah hanya warna):

| Rentang Skor (2 desimal) | `label_key` | Label UI | Warna Solid | Tint Latar | Ikon | Bentuk Visual |
|---|---|---|---|---|---|---|
| `80.00-100.00` | `very_accessible` | Sangat aksesibel | `#0B7A62` | `#E3F3EE` | `circle-check` | Lingkaran + centang |
| `60.00-79.99` | `fairly_accessible` | Cukup aksesibel | `#6E6200` | `#F6F0C8` | `triangle-alert` | Segitiga + tanda seru |
| `40.00-59.99` | `limited` | Aksesibilitas terbatas | `#B33A08` | `#FCE6DA` | `diamond-minus` | Belah ketupat + garis |
| `0.00-39.99` | `hard_to_access` | Sulit diakses | `#7C2D6B` | `#F3E1EF` | `square-x` | Persegi + silang |
| `null` | `unavailable` | Data belum tersedia | `#455A64` | `#E8EEF0` | `circle-help` | Lingkaran putus-putus + tanda tanya |

### 6.2 Indikator kualitas data (`Data terbatas`)
- `completeness` = `jumlah_item_valid / 17` (disimpan sebagai rasio `0..1`, dibulatkan 4 desimal di `ScoreService`).
- `contributor_count` = jumlah `userId` unik yang memiliki submission `APPROVED` dengan minimal satu jawaban non-`UNKNOWN`.
- **`data_limited = true`** apabila:
  - `completeness < 0.40` (kurang dari **40%** dari 17 item, yaitu kurang dari 7 item terjawab), **atau**
  - `contributor_count < 2` (kurang dari **2 kontributor berbeda**).
- Jika `score !== null` dan `data_limited === true`, **`ScoreBadge` tetap menampilkan label skor**, lalu lencana **`Data terbatas`** ditampilkan di sampingnya.
- Jika belum ada kontribusi `APPROVED` (termasuk seluruh **175.489 lokasi impor OpenStreetMap** sebelum ada checklist yang disetujui), sistem menampilkan `score = null`, `Data belum tersedia`, dan `data_limited = true`. **AksesKu tidak pernah mengarang skor dari tag OSM.**

### 6.3 Item bermasalah (`problem_items`)
- Seluruh item dengan `consensus_value < 1` (setelah dibulatkan 2 desimal) dimasukkan ke daftar **"Yang perlu diperhatikan"**.
- `severity`:
  - `"no"` bila `consensus_value < 0.25`
  - `"partial"` bila `0.25 <= consensus_value < 1`
- Urutan prioritas: `consensus_value` terendah lebih dulu, lalu `base_weight` terbesar, lalu kode kriteria (`A1-F2`).

---

## 7. Contoh Hitung Tangan (Terverifikasi Unit Test)

Kedua contoh di bawah ini sesuai langsung dengan pengujian di `tests/score-service.test.ts`.

### Contoh 1: 1 kontributor, profil `WHEELCHAIR`
Jawaban `APPROVED`: `A1 = YES`, `A2 = PARTIAL`, `C1 = NO`, `D1 = UNKNOWN`. Item lain tidak diisi.

| Item | Nilai | Bobot Dasar | Multiplier `WHEELCHAIR` | Bobot Efektif | Pembilang |
|---|---:|---:|---:|---:|---:|
| `A1` | `1.0` | 10 | 1.5 | 15.0 | 15.0 |
| `A2` | `0.5` | 6 | 1.5 | 9.0 | 4.5 |
| `C1` | `0.0` | 12 | 1.5 | 18.0 | 0.0 |
| `D1` | `null` | (kosong) | (kosong) | (kosong) | dikeluarkan |
| **Total** | | | | **42.0** | **19.5** |

- **Skor `WHEELCHAIR`:** `(19.5 / 42.0) × 100 = 46.42857…` menjadi **`46.43`** (tampil **`46`**, label **`Aksesibilitas terbatas`**)
- **Skor kategori:**
  - `A`: `(19.5 / 24.0) × 100 = 81.25` (`2/4` item)
  - `C`: `(0.0 / 18.0) × 100 = 0` (`1/3` item)
  - `D`: `null` (`0/3` item)
- **Kualitas data:** `completeness = 3/17 ≈ 0.1765 (17,65%)`, `contributor_count = 1` sehingga **`data_limited = true`**
- **Item bermasalah:** `C1` (`0`, severity `"no"`), lalu `A2` (`0.5`, severity `"partial"`).

### Contoh 2: 2 kontributor, perbandingan lintas profil (`D1` dan `D3` override)
- **User 1 (`APPROVED`, bobot `1.0`):** `A1 = YES`, `D1 = NO`, `D3 = YES`
- **User 2 (`APPROVED`, bobot `1.0`):** `A1 = PARTIAL`, `D1 = NO`, `D3 = NO`

**Langkah 1: Konsensus per item**
- `A1` (bobot 10): `(1.0 × 1 + 0.5 × 1) / (1 + 1) = 0.75`
- `D1` (bobot 8): `(0.0 × 1 + 0.0 × 1) / (1 + 1) = 0.00`
- `D3` (bobot 6): `(1.0 × 1 + 0.0 × 1) / (1 + 1) = 0.50`

**Langkah 2: Skor per profil**

| Profil | Multiplier `(A1, D1, D3)` | Pembilang | Penyebut | Skor (2 desimal) | Tampil | Label |
|---|---|---:|---:|---:|---:|---|
| `WHEELCHAIR` | `(1.5, 0.3, 0.3)` | `11.25 + 0 + 0.9 = 12.15` | `15 + 2.4 + 1.8 = 19.2` | **`63.28`** | `63` | Cukup aksesibel |
| `BLIND` | `(1.0, 2.0, 0.3)` | `7.5 + 0 + 0.9 = 8.40` | `10 + 16 + 1.8 = 27.8` | **`30.22`** | `30` | Sulit diakses |
| `DEAF` | `(0.5, 0.3, 2.0)` | `3.75 + 0 + 6.0 = 9.75` | `5 + 2.4 + 12 = 19.4` | **`50.26`** | `50` | Aksesibilitas terbatas |

Terlihat jelas mengapa satu fasilitas publik tidak boleh dinilai dengan satu angka tunggal: karena tidak ada guiding block (`D1 = 0`), skor **`BLIND`** turun ke **`30.22`** (`Sulit diakses`), sedangkan pada tempat yang sama skor **`WHEELCHAIR`** mencapai **`63.28`** (`Cukup aksesibel`).

---

## 8. Siklus Hidup Perhitungan Ulang (`recalculatePlace`)

`recalculatePlace(placeId, tx)` bersifat **idempoten** dan berjalan **di dalam transaksi Prisma yang mengunci baris `Place` (`SELECT ... FOR UPDATE`)** sehingga tahan terhadap *race condition*. Skor di-upsert ulang untuk keempat profil pada 3 kejadian:

1. **Admin menyetujui submission (`approveSubmission`):** status berubah menjadi `APPROVED`, lalu skor dihitung ulang dalam transaksi yang sama.
2. **Admin menolak submission yang sebelumnya `APPROVED` (`rejectSubmission`):** kontribusi dicabut dari konsensus, lalu skor dihitung ulang dalam transaksi yang sama. (Menolak submission `PENDING` tidak memengaruhi skor.)
3. **Kontributor mengirim revisi atas lokasi yang sudah punya kontribusi `APPROVED` miliknya (`submitChecklist`, FR-09):** submission aktif lama diubah menjadi `SUPERSEDED` dan `recalculatePlace` langsung dijalankan agar skor publik **tidak lagi memuat** kontribusi lama sebelum revisi baru disetujui.

Seluruh aturan ini diverifikasi oleh unit test di `tests/score-service.test.ts`, `tests/scoring-config.test.ts`, `tests/display-score.test.ts`, `tests/supersede-recalculation.test.ts`, dan `tests/moderation-transaction.test.ts`.
