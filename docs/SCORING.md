# Metodologi & Rumus Scoring — AksesKu

Dokumen ini menjelaskan secara transparan cara AksesKu menghitung skor aksesibilitas per profil kebutuhan, alasan pemilihan bobot, contoh hitungan tangan, dan batasan interpretasinya. Seluruh konstanta disimpan pada satu sumber kebenaran di `src/config/scoring.ts`.

> **Penegasan penting:** Skor AksesKu adalah ringkasan terstruktur dari checklist yang diisi kontributor dan dimoderasi admin. **Skor ini bukan sertifikasi resmi bangunan atau standar audit pemerintah.**

---

## 1. Struktur Checklist (17 Kriteria, Total Bobot Dasar = 100)

Setiap kriteria dijawab dengan empat pilihan:
- **`YES` (Ya) = `1`** — tersedia lengkap dan dapat dipakai mandiri dengan aman.
- **`PARTIAL` (Sebagian) = `0,5`** — tersedia, tetapi kurang memadai atau hanya di sebagian area/pintu.
- **`NO` (Tidak) = `0`** — tidak tersedia atau terhalang.
- **`UNKNOWN` (Tidak tahu)** — dikeluarkan dari pembilang dan penyebut (*mengosongkan lebih baik daripada menebak*).

| Kategori | Kode & Kriteria | Bobot Dasar | Total Kategori |
|---|---|---:|---:|
| **A. Akses masuk** | A1 Jalur tanpa tangga/ramp landai (`10`), A2 Lebar pintu utama memadai (`6`), A3 Permukaan jalur rata dan tidak licin (`5`), A4 Pintu mudah dibuka (`4`) | 10, 6, 5, 4 | **25** |
| **B. Pergerakan dalam bangunan** | B1 Lift atau layanan di lantai dasar (`10`), B2 Tombol lift taktil/braille atau pengumuman suara (`4`), B3 Koridor lebar dan bebas hambatan (`6`) | 10, 4, 6 | **20** |
| **C. Toilet** | C1 Toilet aksesibel (`12`), C2 Ruang putar kursi roda (`4`), C3 Pegangan/handrail (`4`) | 12, 4, 4 | **20** |
| **D. Navigasi dan informasi** | D1 Guiding block menerus (`8`), D2 Penanda jelas/kontras/braille (`6`), D3 Informasi visual untuk layanan (`6`) | 8, 6, 6 | **20** |
| **E. Parkir dan drop-off** | E1 Parkir khusus disabilitas (`6`), E2 Jalur parkir ke pintu aman dan landai (`4`) | 6, 4 | **10** |
| **F. Layanan pendukung** | F1 Petugas siap membantu (`3`), F2 Kursi roda pinjaman atau kursi tunggu (`2`) | 3, 2 | **5** |
| **Total** | **17 item aktif** | | **100** |

*Catatan standar teknis:* ukuran fisik spesifik (seperti batas lebar pintu dalam sentimeter atau derajat kemiringan ramp) **perlu verifikasi ke acuan resmi** (mis. Permen PUPR terkait kemudahan bangunan gedung) sebelum dicantumkan sebagai standar numerik final.

---

## 2. Alasan Bobot & Multiplier 4 Profil

Satu fasilitas dapat sangat ramah bagi satu kelompok, tetapi sulit bagi kelompok lain. Karena itu, setiap kategori diberi multiplier berbeda per profil, ditambah 3 override item khusus:

| Kategori / Override | Kursi roda | Tunanetra | Tuli | Lansia | Alasan Utama |
|---|---:|---:|---:|---:|---|
| A. Akses masuk | `1,5` | `1,0` | `0,5` | `1,3` | Pintu masuk & ramp paling menentukan mobilitas kursi roda & lansia |
| B. Pergerakan dalam bangunan | `1,5` | `1,0` | `0,5` | `1,3` | Lift & koridor bebas hambatan krusial bagi mobilitas fisik |
| C. Toilet | `1,5` | `0,7` | `0,3` | `1,3` | Toilet aksesibel & handrail sangat vital bagi kursi roda & lansia |
| D. Navigasi dan informasi | `0,3` | `2,0` | `2,0` | `0,8` | Orientasi arah & informasi layanan utama bagi tunanetra & tuli |
| E. Parkir dan drop-off | `1,3` | `0,5` | `0,3` | `1,0` | Zona turun/parkir lebar sangat penting bagi pengguna kursi roda |
| F. Layanan pendukung | `1,0` | `1,5` | `1,5` | `1,0` | Bantuan petugas penting bagi navigasi tunanetra & komunikasi tuli |
| **Override `B2`** (Lift taktil/suara) | `0,3` | **`2,0`** | `0,3` | `0,3` | Mengganti multiplier kategori B: krusial khusus tunanetra |
| **Override `D1`** (Guiding block) | `0,3` | **`2,0`** | `0,3` | `0,3` | Mengganti multiplier kategori D: krusial khusus tunanetra |
| **Override `D3`** (Info visual layanan) | `0,3` | `0,3` | **`2,0`** | `0,3` | Mengganti multiplier kategori D: krusial khusus tuli |

---

## 3. Rumus Konsensus & Skor Profil

### Langkah 1 — Konsensus per Item
Hanya kontribusi berstatus **`APPROVED`** yang masuk perhitungan. Pada MVP P0, seluruh kontributor memiliki bobot setara **`1,0`** (fitur bobot kepercayaan lanjutan & peluruhan umur disiapkan di konfigurasi tetapi nonaktif agar tidak menimbulkan bias dominasi).

$$\text{nilai\_item} = \frac{\sum (\text{nilai\_jawaban} \times \text{bobot\_kontributor})}{\sum \text{bobot\_kontributor}}$$

### Langkah 2 — Skor Profil & Pembulatan Tunggal
Hanya item yang memiliki minimal 1 jawaban non-`UNKNOWN` yang masuk perhitungan:

$$\text{Skor}_p = \text{round}\!\left(\frac{\sum (\text{bobot\_item} \times \text{multiplier}_p \times \text{nilai\_item})}{\sum (\text{bobot\_item} \times \text{multiplier}_p)} \times 100\right)$$

Seluruh skor dibulatkan ke **bilangan bulat terdekat (`Math.round`)** di satu tempat (`roundScore`) sebelum disimpan, dikirim lewat API, dan dipetakan ke label sehingga angka tampilan tidak pernah bertentangan dengan rentang label:
- **`80–100`**: Sangat aksesibel (lingkaran + centang, `#0B7A62`)
- **`60–79`**: Cukup aksesibel (segitiga + tanda seru, `#6E6200`)
- **`40–59`**: Aksesibilitas terbatas (belah ketupat + garis, `#B33A08`)
- **`0–39`**: Sulit diakses (persegi + silang, `#7C2D6B`)
- **`null`**: Data belum tersedia (lingkaran putus-putus + tanda tanya, `#455A64`)

---

## 4. Contoh Hitung Tangan (Acuan Unit Test)

Misalkan 1 kontributor `APPROVED` mengisi untuk **Profil Kursi roda**:
- `A1` = `YES` (`1`), bobot `10`, multiplier A = `1,5` → `10 × 1,5 × 1 = 15,0` (penyebut `15,0`)
- `A2` = `PARTIAL` (`0,5`), bobot `6`, multiplier A = `1,5` → `6 × 1,5 × 0,5 = 4,5` (penyebut `9,0`)
- `C1` = `NO` (`0`), bobot `12`, multiplier C = `1,5` → `12 × 1,5 × 0 = 0,0` (penyebut `18,0`)
- Item lain = `UNKNOWN` (dikeluarkan)

$$\text{Skor}_{\text{kursi roda}} = \text{round}\!\left(\frac{15 + 4,5 + 0}{15 + 9 + 18} \times 100\right) = \text{round}\!\left(\frac{19,5}{42} \times 100\right) = \text{round}(46,43) = 46$$

- Label: **Aksesibilitas terbatas** (`40–59`).
- Kelengkapan total: `3 / 17 = 18%` (`< 40%`) dan kontributor = `1` (`< 2`) → otomatis menampilkan lencana **Data terbatas**.
- Kelengkapan per kategori: `A (2/4 item · skor 81)`, `C (1/3 item · skor 0)`, kategori lain `0/n · Belum ada data`.
- Item bermasalah (*Yang perlu diperhatikan*): `C1` (`Tidak tersedia`), `A2` (`Sebagian`).

---

## 5. Penanganan Data Minim & Transparansi
- **Tidak ada skor rekaan:** lokasi baru atau data OSM tanpa kontribusi `APPROVED` selalu tampil `Data belum tersedia` (`score = null`).
- **Indikator `Data terbatas`:** muncul berdampingan dengan skor apabila kelengkapan `< 40%` **atau** jumlah kontributor unik `< 2`.
- **Kelengkapan per kategori:** ditampilkan `(answered/total item)` pada setiap batang A–F agar pengguna tidak tertipu oleh skor tinggi dari sedikit item yang terjawab.
