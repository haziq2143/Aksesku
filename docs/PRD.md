# PRD — AksesKu
## Peta Aksesibilitas Fasilitas Publik

**Kompetisi:** IT Competition 2026 — Web Development  
**Tema:** Empowering Innovation Through Technology  
**Subtema:** Pelayanan Publik  
**Versi:** 2.0 — Revisi stack Next.js + Prisma  
**Status:** Draft implementasi kompetisi

---

## 1. Ringkasan Produk

AksesKu adalah platform web responsif berbasis peta yang membantu masyarakat, khususnya penyandang disabilitas dan lansia, mengetahui tingkat aksesibilitas fasilitas publik sebelum berkunjung.

Informasi aksesibilitas disusun dari checklist terstandar yang diisi kontributor. Pengguna dapat memilih profil kebutuhan—kursi roda, tunanetra, tuli, atau lansia—untuk melihat skor dan rincian yang relevan. Setiap skor dapat ditelusuri ke data checklist, jumlah kontributor, kelengkapan data, dan waktu pembaruan.

**Nilai utama:** pengguna tidak hanya melihat apakah sebuah tempat ada di peta, tetapi memperoleh gambaran fasilitas apa yang tersedia dan hambatan apa yang mungkin ditemui.

## 2. Masalah yang Diselesaikan

- Informasi aksesibilitas fasilitas publik tersebar, tidak terperinci, dan tidak terstandar.
- Pengguna sering baru mengetahui hambatan akses setelah tiba di lokasi.
- Kebutuhan setiap kelompok berbeda; fasilitas yang mudah diakses pengguna kursi roda belum tentu mudah digunakan tunanetra atau tuli.
- Pengelola fasilitas membutuhkan masukan yang lebih terstruktur tentang kekurangan fasilitasnya.

**Pernyataan masalah:** Penyandang disabilitas dan lansia membutuhkan informasi aksesibilitas fasilitas publik yang terperinci, transparan, dan dapat diperiksa sebelum mereka berkunjung.

## 3. Tujuan dan Batasan

### Tujuan
1. Menampilkan peta fasilitas publik beserta skor aksesibilitas per profil kebutuhan.
2. Menjelaskan alasan di balik skor melalui rincian checklist.
3. Memungkinkan kontributor mengirim penilaian fasilitas dengan alur sederhana.
4. Menyediakan moderasi agar kontribusi yang masuk tidak langsung memengaruhi skor.
5. Menampilkan tingkat kelengkapan dan kebaruan data agar pengguna memahami keterbatasannya.

### Non-tujuan
- Navigasi/rute turn-by-turn.
- Aplikasi mobile native.
- Sertifikasi resmi aksesibilitas bangunan.
- Penilaian foto otomatis dengan AI/computer vision.
- Pengukuran kondisi sensori berdasarkan slot waktu pada MVP.
- Integrasi sistem pengelola fasilitas eksternal.

## 4. Target Pengguna

| Persona | Kebutuhan utama |
|---|---|
| Pengguna kursi roda | Ramp, jalur tanpa tangga, lift, toilet aksesibel, parkir |
| Tunanetra | Guiding block, penanda taktil/braille, informasi suara |
| Tuli/kurang dengar | Informasi visual dan dukungan komunikasi |
| Lansia/pendamping | Jalur landai, tempat duduk, toilet yang mudah digunakan |
| Kontributor | Form penilaian yang jelas dan cepat |
| Admin | Moderasi kontribusi dan pengelolaan data |

## 5. Proposisi Nilai dan Diferensiasi

AksesKu tidak mengklaim sebagai peta pertama yang membahas aksesibilitas. Pembeda yang dituju:
- Checklist lebih terperinci daripada label aksesibilitas biner.
- Skor dihitung per profil kebutuhan.
- Skor dapat dijelaskan hingga item checklist.
- Jumlah kontributor, kelengkapan, dan tanggal pembaruan ditampilkan sebagai indikator kepercayaan.
- Data kontribusi dimoderasi sebelum memengaruhi skor.

Klaim komparatif terhadap produk lain harus diverifikasi sebelum dicantumkan dalam proposal.

## 6. Ruang Lingkup MVP

### P0 — Wajib berfungsi

| Fitur | Deskripsi |
|---|---|
| Peta interaktif | Peta Leaflet + OpenStreetMap, marker berwarna, pencarian nama tempat |
| Filter profil | Kursi roda, tunanetra, tuli, lansia |
| Detail fasilitas | Skor, kategori, item checklist, kontributor, kelengkapan, tanggal pembaruan |
| Kontribusi checklist | Kontributor mengisi checklist untuk lokasi yang tersedia |
| Tambah lokasi | Kontributor mengajukan lokasi baru; status menunggu moderasi |
| Autentikasi dan role | Pengunjung, kontributor, admin |
| Scoring engine | Menghitung skor per profil dari kontribusi yang disetujui |
| Moderasi admin | Menyetujui/menolak kontribusi dan pengajuan lokasi |

### P1 — Hanya setelah P0 stabil
- Laporan fasilitas rusak.
- Import data OSM tambahan.
- Dashboard statistik admin.
- Upload foto bukti, bila waktu dan penyimpanan sudah stabil.

### P2 — Di luar target kompetisi
- Mode kontras tinggi dan pengaturan ukuran teks lanjutan.
- Ekspor PDF/CSV.
- Lapisan ramah sensori dan rekomendasi waktu kunjungan.
- Navigasi rute.

**Aturan scope:** jangan mulai P1 sebelum alur peta → detail → kontribusi → moderasi → pembaruan skor berjalan end-to-end.

## 7. Alur Pengguna Utama

### Pengunjung
1. Membuka peta.
2. Memilih profil kebutuhan.
3. Mencari atau memilih fasilitas.
4. Membaca skor, rincian checklist, dan indikator kelengkapan data.

### Kontributor
1. Login.
2. Memilih fasilitas atau mengajukan lokasi baru.
3. Mengisi checklist.
4. Mengirim kontribusi dengan status `PENDING`.
5. Melihat status kontribusi.

### Admin
1. Membuka antrean moderasi.
2. Memeriksa kontribusi dan lokasi baru.
3. Menyetujui atau menolak.
4. Jika disetujui, sistem menghitung ulang skor fasilitas.

## 8. Checklist Aksesibilitas dan Bobot

Setiap item dijawab:
- `YES` = 1
- `PARTIAL` = 0,5
- `NO` = 0
- `UNKNOWN` = dikeluarkan dari perhitungan

Total bobot dasar kategori A–F = 100.

| Kategori | Item | Bobot |
|---|---|---:|
| A. Akses masuk | A1 Jalur tanpa tangga/ramp landai | 10 |
| | A2 Lebar pintu utama memadai | 6 |
| | A3 Permukaan jalur rata dan tidak licin | 5 |
| | A4 Pintu mudah dibuka | 4 |
| B. Pergerakan | B1 Lift atau layanan di lantai dasar | 10 |
| | B2 Tombol lift taktil/braille atau pengumuman suara | 4 |
| | B3 Koridor lebar dan bebas hambatan | 6 |
| C. Toilet | C1 Toilet aksesibel | 12 |
| | C2 Ruang putar kursi roda | 4 |
| | C3 Pegangan/handrail | 4 |
| D. Navigasi dan informasi | D1 Guiding block menerus | 8 |
| | D2 Penanda jelas, kontras, atau braille | 6 |
| | D3 Informasi visual untuk layanan | 6 |
| E. Parkir dan drop-off | E1 Parkir khusus disabilitas | 6 |
| | E2 Jalur parkir ke pintu aman dan landai | 4 |
| F. Layanan pendukung | F1 Petugas siap membantu | 3 |
| | F2 Kursi roda pinjaman/kursi tunggu | 2 |

Catatan: ukuran teknis seperti lebar pintu harus diverifikasi terhadap acuan resmi sebelum dijadikan klaim standar dalam proposal atau panduan final.

### Multiplier profil

| Kategori | Kursi roda | Tunanetra | Tuli | Lansia |
|---|---:|---:|---:|---:|
| A. Akses masuk | 1,5 | 1,0 | 0,5 | 1,3 |
| B. Pergerakan | 1,5 | 1,0 | 0,5 | 1,3 |
| C. Toilet | 1,5 | 0,7 | 0,3 | 1,3 |
| D. Navigasi/informasi | 0,3 | 2,0 | 2,0 | 0,8 |
| E. Parkir | 1,3 | 0,5 | 0,3 | 1,0 |
| F. Layanan | 1,0 | 1,5 | 1,5 | 1,0 |

D1 dan B2 mendapat bobot utama untuk profil tunanetra; D3 mendapat bobot utama untuk profil tuli. Untuk profil lain, gunakan multiplier 0,3 pada item khusus tersebut.

## 9. Scoring Engine dan Konsensus

### Konsensus per item
- Kontribusi yang dihitung hanya yang berstatus `APPROVED`.
- Bobot kontributor awal: biasa = 1,0; dengan bukti foto yang diverifikasi = 1,5; kontributor tepercaya/admin = 2,0.
- Jawaban `UNKNOWN` diabaikan.
- Kontribusi berusia lebih dari 12 bulan dapat diberi bobot 0,5.
- Untuk menghindari kompleksitas MVP, bobot kepercayaan dapat dimulai dari 1,0 untuk semua kontributor; bobot lanjutan diaktifkan setelah alur dasar stabil.

### Rumus konsensus item

`nilai_item = Σ(nilai_jawaban × bobot_kontributor) / Σ(bobot_kontributor)`

### Rumus skor profil

`Skor_p = (Σ(bobot_item × multiplier_p × nilai_item) / Σ(bobot_item × multiplier_p)) × 100`

Hanya item yang memiliki jawaban valid yang masuk perhitungan.

### Label skor

| Skor | Label |
|---:|---|
| 80–100 | Sangat aksesibel |
| 60–79 | Cukup aksesibel |
| 40–59 | Aksesibilitas terbatas |
| 0–39 | Sulit diakses |

Tampilkan `Data terbatas` jika kelengkapan item kurang dari 40% atau jumlah kontributor kurang dari 2. Skor tetap harus disertai jumlah kontributor, persentase item terisi, dan tanggal pembaruan. Jangan menyajikan skor sebagai sertifikasi resmi.

## 10. Kebutuhan Fungsional

| ID | Kebutuhan |
|---|---|
| FR-01 | Sistem menampilkan peta dan marker fasilitas |
| FR-02 | Pengguna dapat mencari nama dan memfilter kategori/profil |
| FR-03 | Detail menampilkan skor, rincian kategori, item bermasalah, dan indikator data |
| FR-04 | Kontributor dapat mengirim checklist |
| FR-05 | Kontributor dapat mengajukan lokasi baru |
| FR-06 | Kontribusi baru berstatus `PENDING` |
| FR-07 | Admin dapat menyetujui/menolak kontribusi dan lokasi |
| FR-08 | Skor dihitung ulang setelah kontribusi disetujui |
| FR-09 | Satu kontributor memiliki satu kontribusi aktif per lokasi; revisi menggantikan kontribusi aktif sebelumnya melalui riwayat yang tetap tersimpan |
| FR-10 | Sistem membatasi akses berdasarkan role |
| FR-11 | Data peta hanya mengembalikan field yang diperlukan untuk tampilan marker |

## 11. Kebutuhan Non-Fungsional

- Responsif dan nyaman digunakan di ponsel.
- Kontras memadai, label form jelas, navigasi keyboard, dan informasi tidak hanya dibedakan dengan warna.
- Validasi input di server; validasi browser tidak dianggap sebagai pengamanan.
- Otorisasi role dilakukan di server untuk setiap aksi terlindungi.
- Password dan session ditangani oleh solusi autentikasi yang teruji; jangan membuat mekanisme password sendiri.
- Foto (jika diaktifkan) dibatasi tipe dan ukuran, nama file dibuat aman, dan metadata sensitif dihindari.
- Rahasia hanya di environment variables dan tidak pernah di-commit.
- Skor memiliki unit test untuk kasus normal, data kosong, `UNKNOWN`, dan kontribusi yang ditolak.
- README menjelaskan setup, migrasi, seed, akun demo, dan deployment.

## 12. Arsitektur dan Tech Stack

| Lapisan | Teknologi | Tanggung jawab |
|---|---|---|
| Web framework | Next.js App Router + TypeScript | Halaman, routing, server rendering, server-side logic |
| UI | React + Tailwind CSS | Komponen dan tampilan responsif |
| Peta | Leaflet + OpenStreetMap | Peta dan marker |
| Database | PostgreSQL | Data pengguna, tempat, checklist, kontribusi, skor |
| ORM | Prisma | Schema, query, migration, seeding |
| Validasi | Zod | Validasi payload dan form di server |
| Auth | Auth.js atau solusi auth teruji yang dipilih tim | Login, session, role |
| Hosting | Vercel | Deployment web |
| PostgreSQL hosting | Provider PostgreSQL terkelola yang kompatibel dengan Prisma | Database produksi |

**Keputusan implementasi:** gunakan satu aplikasi Next.js untuk frontend dan backend pada MVP. Jangan menambah NestJS atau backend service terpisah.

### Pola arsitektur

`Browser → Next.js page/components → Server Actions/Route Handlers → service layer → Prisma → PostgreSQL`

- Komponen peta dan interaksi browser menjadi Client Components seperlunya.
- Query data sensitif dan akses database hanya dilakukan di server.
- `ScoreService` menjadi modul domain terpisah dari komponen UI.
- `Prisma` hanya diakses dari server-side code.
- Route Handler dipakai untuk endpoint JSON peta dan integrasi yang memang membutuhkan HTTP API.
- Server Actions dapat digunakan untuk mutasi form internal, dengan validasi Zod dan pemeriksaan autentikasi/otorisasi di setiap aksi.

## 13. Model Data Konseptual

| Model | Kolom/relasi inti |
|---|---|
| User | id, name, email, password/auth provider fields, role |
| PlaceCategory | id, name |
| Place | id, name, categoryId, address, latitude, longitude, source, status, createdById |
| Criterion | id, code, categoryCode, label, baseWeight, helpText |
| Profile | id, code, name |
| CriterionProfileWeight | criterionId, profileId, multiplier |
| Submission | id, placeId, userId, status, notes, createdAt |
| SubmissionAnswer | id, submissionId, criterionId, value |
| SubmissionPhoto | id, submissionId, criterionId?, storagePath |
| PlaceScore | id, placeId, profileId, score, completeness, contributorCount, updatedAt |
| IssueReport (P1) | id, placeId, userId, description, status, createdAt |

Gunakan relasi dan constraint database untuk integritas data. Tambahkan unique constraint yang sesuai, misalnya satu jawaban per submission dan criterion, serta satu kontribusi aktif per user-place bila model riwayat dipakai.

## 14. Data Awal dan Demo

- Siapkan 15–20 fasilitas yang dapat diverifikasi tim untuk demo awal.
- Target demo 30 lokasi hanya jika data yang tersedia dapat dipertanggungjawabkan.
- Bedakan data hasil kontribusi lapangan, data OSM, dan data seed.
- Jangan mengarang skor aksesibilitas dari tag OSM. Jika belum ada checklist, tampilkan `Data belum tersedia` atau `Data terbatas`.
- Pastikan setiap lokasi memiliki nama, kategori, alamat ringkas, koordinat yang masuk akal, dan sumber data.

## 15. Metrik Keberhasilan

- Alur pencarian → detail → kontribusi → moderasi → skor berhasil.
- Jumlah lokasi dengan informasi yang dapat diverifikasi.
- Persentase lokasi dengan data memadai.
- Jumlah kontribusi yang disetujui.
- Waktu pengisian checklist (target awal sekitar 3 menit).
- Hasil pengujian responsif dan aksesibilitas dasar.

## 16. Risiko dan Mitigasi

| Risiko | Mitigasi |
|---|---|
| Data awal minim | Prioritaskan sejumlah lokasi yang benar-benar diverifikasi |
| Kontribusi tidak akurat/spam | Status pending, moderasi, rate limit, indikator kepercayaan |
| Rumus dianggap arbitrer | Dokumentasikan alasan bobot, uji skenario, hindari klaim sertifikasi |
| Scope melebar | Bekukan P0; sensori dan fitur tambahan ditunda |
| Peta berat/lambat | Batasi data per viewport atau gunakan pagination/cluster |
| Kebocoran data | Akses database server-side, otorisasi per aksi, environment secrets |
| Gagal deploy | Deploy skeleton sedini mungkin dan uji migration di environment target |

## 17. Jadwal Kerja 10 Hari

| Tanggal | Target |
|---|---|
| 18 Des | Kunci scope, repo, setup Next.js/Prisma/PostgreSQL, kontrak data, deploy skeleton |
| 19 Des | Schema inti, migration, seed criteria/profile/place, peta dummy |
| 20 Des | Auth/role dan form kontribusi |
| 21 Des | Submission persistence dan ScoreService + unit test |
| 22 Des | Detail fasilitas, skor per profil, pencarian/filter |
| 23 Des | Moderasi admin dan recalculate score |
| 24 Des | Integrasi end-to-end, data awal, responsif dan aksesibilitas dasar |
| 25 Des | Deploy production, uji alur live dan perbaikan bug |
| 26 Des | README, proposal, screenshot, video demo cadangan |
| 27 Des | Freeze kode, audit repo, latihan presentasi |
| 28 Des | Buffer dan pengumpulan |

**Prioritas mutlak:** jika jadwal meleset, potong P1/P2, bukan mengorbankan alur inti atau keamanan.

## 18. Demo 10 Menit

1. Masalah dan persona (1 menit).
2. Pembeda AksesKu (1 menit).
3. Demo peta, filter profil, detail, dan penjelasan skor (3 menit).
4. Demo kontribusi dan moderasi hingga skor berubah (2 menit).
5. Arsitektur, scoring, dan keamanan (2 menit).
6. Dampak dan pengembangan berikutnya (1 menit).

Siapkan jawaban: bagaimana skor dihitung, bagaimana data divalidasi, bagaimana mencegah spam, mengapa bobot dipilih, dan bagaimana sistem menangani data yang belum cukup.
