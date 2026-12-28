# Alur Cara Penggunaan Aplikasi — AksesKu

> Dokumen ini disusun sebagai bahan **Bab Alur Sistem / Cara Penggunaan** pada proposal **AksesKu — Peta Aksesibilitas Fasilitas Publik**. Seluruh nama halaman, rute, dan mekanisme di bawah ini disesuaikan dengan implementasi aktual aplikasi.

---

## 1. Gambaran Umum Sistem

**AksesKu** membantu masyarakat—khususnya **pengguna kursi roda**, **tunanetra**, **tuli/kurang dengar**, serta **lansia dan pendamping**—menilai tingkat aksesibilitas fasilitas publik sebelum berkunjung. Setiap skor dihitung secara transparan dari checklist terstandar **17 kriteria (A1–F2)** yang dikirim oleh kontributor dan diverifikasi oleh administrator sebelum dipublikasikan.

### Diagram Alur Utama

```mermaid
flowchart TD
    A["Pengguna membuka AksesKu (/)"] --> B{"Peran Pengguna"}

    B -->|"Publik / Pengunjung"| C["Pilih Profil Kebutuhan\n(Kursi Roda / Tunanetra / Tuli / Lansia)"]
    C --> D["Peta Aksesibilitas (/map)\nCari lokasi, filter skor, heatmap"]
    D --> E["Detail Lokasi (/places/id)\nSkor, kategori A–F, hambatan aktif,\nMode Suara, Simulator & PDF"]
    D --> F["Perencana Rute (/route)\nGPS titik awal, rekomendasi jalur & alternatif"]
    C --> G["Live AR Scanner (/scanner)\nDeteksi hambatan via kamera"]

    B -->|"Kontributor (Login)"| H["Masuk / Daftar (/login, /register)"]
    H --> I["Ajukan Lokasi Baru (/places/new)"]
    H --> J["Isi Checklist 17 Kriteria (/places/id/contribute)\n+ Opsional AI Auto-Audit Foto"]
    H --> K["Lapor Hambatan Sementara (/places/id)\nDurasi 24–72 jam + Bukti Foto (Opsional)"]
    I --> L["Status: Menunggu Verifikasi Admin\n(Dipantau di /me/submissions)"]
    J --> L
    K --> K1["Tampil Sementara Khusus Pelapor\n(Belum Memotong Skor Resmi)"]
    K1 --> L

    L --> M["Panel Moderasi Admin (/admin)\nTinjau Data, Hasil AI & Bukti Foto"]
    M -->|"Disetujui"| N["Publikasi ke Peta & Pembaruan Skor\n+ Kenaikan Progres trustLevel"]
    M -->|"Ditolak + Alasan"| O["Catatan Penolakan (reviewNote)\nTampil ke Kontributor di /me/submissions"]
    N --> E
    N -->|"Total disetujui ≥ 5"| P["Otomatis naik ke\nKontributor Tepercaya (Level 2 · bobot 2×)"]
```

---

## 2. Peran Pengguna

| Peran | Akses Utama |
|---|---|
| **Pengunjung / Publik** | Mengakses halaman utama, peta aksesibilitas, detail lokasi, Mode Suara, perencana rute, AR Scanner, simulator dampak, dan laporan PDF **tanpa wajib login**. |
| **Kontributor** | Seluruh akses publik ditambah hak mengajukan lokasi baru, mengisi checklist 17 kriteria (dengan bantuan AI Auto-Audit foto opsional), melaporkan hambatan sementara (24–72 jam) **beserta bukti foto opsional**, serta memantau riwayat, alasan penolakan, dan level kepercayaan akun. |
| **Administrator** | Memeriksa antrean moderasi (`/admin`) beserta **bukti foto dan ringkasan AI**, menyetujui atau menolak pengajuan lokasi, penilaian checklist, dan laporan hambatan (lengkap dengan alasan penolakan opsional), serta menandai hambatan sementara sebagai selesai diperbaiki. |

---

## 3. Alur Penggunaan Berdasarkan Skenario

### A. Pengunjung / Publik (Tanpa Login)

1. **Halaman Utama (`/`)**
   - Pengguna membaca ringkasan cara kerja AksesKu dan mencoba simulasi profil aksesibilitas pada halaman depan.
   - Dari halaman ini, pengguna dapat langsung masuk ke **Peta Aksesibilitas**, **Rencana Rute**, **AR Scanner**, atau halaman **Masuk/Daftar**.
2. **Menjelajahi Peta Aksesibilitas (`/map`)**
   - Pengguna memilih **profil kebutuhan** (Kursi Roda, Tunanetra, Tuli/Kurang Dengar, atau Lansia) agar warna penanda, skor, dan prioritas kriteria menyesuaikan kebutuhannya.
   - Pengguna dapat mencari fasilitas berdasarkan nama/wilayah, memfilter kategori, menampilkan lapisan **blind spot heatmap** (wilayah yang masih minim data), serta mengaktifkan navigasi suara **Halo AksesKu**.
   - Peta otomatis memusatkan tampilan saat pengguna memilih lokasi tertentu, namun tetap membebaskan pengguna untuk melakukan *zoom out* dan menggeser peta secara leluasa.
3. **Melihat Detail Lokasi (`/places/[id]`)**
   - Menampilkan **skor aksesibilitas efektif**, label status yang ramah buta warna (warna + bentuk ikon + teks), rincian **6 kategori (A–F)**, daftar item bermasalah, jumlah kontributor, tingkat kelengkapan data, dan waktu pembaruan terakhir.
   - Pengguna dapat menekan **Bacakan (Mode Suara)** agar ringkasan lokasi dan peringatan hambatan aktif dibacakan otomatis.
   - Tersedia pula **Simulator Dampak Perbaikan** (melihat proyeksi kenaikan skor apabila kendala tertentu diperbaiki) dan fitur **Unduh Laporan PDF**.
4. **Merencanakan Rute (`/route`)**
   - Pengguna dapat menekan **`Gunakan lokasi saya sebagai titik awal`** untuk memakai posisi GPS perangkat sebagai titik awal (cukup memilih **1 fasilitas tujuan**, maksimal 4 tujuan bila memakai GPS; total maksimal 5 titik).
   - Titik awal GPS ditandai khusus (`isOrigin`) sehingga tidak memicu peringatan palsu *"belum dinilai"* dan tidak merusak skor rute, namun **hambatan koridor** (radius 250 m di sepanjang jalur) tetap diperiksa.
   - Tersedia pula **pintasan suara 1 kalimat** melalui **Halo AksesKu** dari halaman mana pun, misalnya *"Rute dari sini ke Stasiun Cilegon"* atau *"Arahkan dari lokasi saya ke RS Kurnia"*, yang otomatis membuka `/route`, mengaktifkan GPS, menambahkan tujuan, dan menghitung rute serta jalur alternatif.
   - Pengguna juga dapat menekan **`Lokasi saya`** di halaman `/route` secara suara maupun manual untuk memperbarui titik awal GPS, lalu membuka navigasi jalan kaki langsung di Google Maps.
5. **Memindai Hambatan Sekitar (`/scanner`)**
   - Pengguna mengaktifkan kamera perangkat untuk memindai hambatan fisik di lapangan secara langsung melalui fitur **Live AR Scanner** (dengan mode *Hambatan* dan *Menyeberang*).
   - Peringatan suara pada mode *Menyeberang* dilengkapi filter keselamatan agar tidak pernah memberikan perintah mutlak (*"jalan sekarang"*), dan sistem otomatis kembali ke deteksi radar lokal bila layanan AI sibuk atau batas pemindaian (30/menit) tercapai.
6. **Pemasangan di Perangkat Seluler (PWA)**
   - AksesKu menyediakan web app manifest (`/manifest.webmanifest`) sehingga pengguna maupun juri dapat menambahkan aplikasi ke layar utama (*Add to Home Screen*) pada ponsel agar terasa seperti aplikasi native saat digunakan di lapangan.

### B. Kontributor (Wajib Login)

1. **Registrasi & Masuk (`/register`, `/login`)**
   - Pengguna membuat akun baru atau masuk menggunakan email dan kata sandi yang terdaftar.
2. **Mengajukan Lokasi Baru (`/places/new`)**
   - Jika fasilitas publik belum tercatat di peta, kontributor mengisi nama, kategori, alamat, dan memilih titik koordinat pada peta (lintang/bujur terisi otomatis atau dapat diisi manual).
   - Sistem memvalidasi koordinat secara ketat di sisi browser maupun server: input kosong, spasi, atau titik tidak valid seperti `(0, 0)` (*Null Island*) ditolak otomatis.
   - Pengajuan masuk ke antrean **Menunggu Verifikasi Admin** agar terhindar dari duplikasi atau lokasi fiktif.
3. **Mengisi Penilaian Checklist 17 Kriteria (`/places/[id]/contribute`)**
   - Halaman ini hanya dapat diakses untuk lokasi yang benar-benar ada dan sudah berstatus disetujui (`APPROVED`); tautan dengan ID tidak valid atau lokasi belum disetujui otomatis diarahkan ke halaman **404 (Tidak Ditemukan)** yang ramah pengguna.
   - Kontributor dapat mengunggah foto fasilitas untuk memanfaatkan **AI Auto-Audit (Gemini Vision)** sebagai asisten lapis pertama. Sistem memberi saran jawaban checklist sekaligus memeriksa kualitas foto (*jelas*, *buram*, atau *tidak relevan*).
   - Penggunaan AI dibatasi **maksimal 15 kali per jam per pengguna** untuk menjaga ketersediaan layanan. Jika kuota tercapai atau layanan AI tidak tersedia, kontributor tetap dapat mengisi seluruh checklist secara manual.
   - Kontributor memeriksa hasil, melengkapi 17 kriteria (A1–F2) dengan pilihan **Ya**, **Sebagian**, **Tidak**, atau **Tidak tahu**, menambahkan catatan bila perlu, lalu mengirim penilaian.
   - Halaman menampilkan kartu konfirmasi berstatus **Menunggu verifikasi** beserta tautan ke riwayat kontribusi.
4. **Melaporkan Hambatan Sementara (`/places/[id]`)**
   - Saat menemukan gangguan mendadak (mis. lift mati, *guiding block* rusak, atau ramp terhalang), kontributor menekan **Laporkan hambatan sementara**.
   - Kontributor memilih jenis hambatan, tingkat risiko (*Sedang* / *Kritis*), masa aktif peringatan (**24, 48, atau 72 jam**), ringkasan, detail lokasi/jalur alternatif, serta **bukti foto lapangan (opsional)** yang otomatis dikompresi (JPEG/PNG/WEBP).
   - Setelah dikirim:
     - Muncul kartu konfirmasi status **Menunggu verifikasi** beserta keterangan bahwa peringatan akan aktif selama durasi terpilih **setelah diverifikasi admin**.
     - Laporan (termasuk **pratinjau foto** jika dilampirkan) langsung muncul di bawah bagian peringatan dengan kartu garis putus-putus yang **hanya terlihat oleh pelapor sendiri** dan **belum memotong skor resmi** sampai diverifikasi admin.
5. **Memantau Status & Level Kepercayaan (`/me/submissions`)**
   - Menampilkan badge **Level Kepercayaan Kontributor** (`Level 1` menuju `Level 2 — Kontributor Tepercaya` setelah **5 kontribusi disetujui**, dengan bobot penilaian **2×**) beserta progress bar pencapaian.
   - Menampilkan 3 daftar terpisah: **Penilaian checklist**, **Pengajuan lokasi baru**, dan **Laporan hambatan sementara** (beserta thumbnail bukti foto bila dilampirkan).
   - Jika pengajuan masih `Menunggu`, laporan sementara menampilkan informasi estimasi masa aktif (*"Aktif X jam, mulai dihitung setelah disetujui admin"*).
   - Jika pengajuan **Ditolak**, kontributor dapat membaca **Alasan penolakan** yang dikirim admin agar dapat memperbaiki data pada pengajuan berikutnya.

### C. Administrator (Wajib Role `ADMIN`)

1. **Membuka Antrean Moderasi (`/admin`)**
   - Administrator melihat tiga tab antrean: **Penilaian**, **Lokasi**, dan **Laporan hambatan**, lengkap dengan ringkasan jumlah antrean aktif.
2. **Meninjau & Menyetujui Pengajuan**
   - Untuk **Penilaian checklist**, admin meninjau rincian jawaban serta ringkasan hasil AI Auto-Audit (jika tersedia). Saat disetujui, sistem langsung menghitung ulang skor lokasi untuk keempat profil disabilitas secara transaksional.
   - Untuk **Lokasi baru**, admin memeriksa potensi duplikasi lokasi terdekat di sekitar koordinat yang diajukan. Saat disetujui, lokasi tampil di peta publik dengan status data awal *"Data belum tersedia"* (tidak diberi skor fiktif).
   - Untuk **Laporan hambatan sementara**, admin memverifikasi detail laporan beserta **bukti foto dari pelapor** (jika dilampirkan). Saat disetujui, penghitung masa aktif (**24–72 jam**) mulai berjalan, peringatan tampil ke publik, dibacakan oleh Mode Suara, dan menyesuaikan skor sementara.
   - Setiap persetujuan otomatis memperbarui progres kenaikan **Level Kepercayaan (`trustLevel`)** milik kontributor terkait.
3. **Menolak Pengajuan dengan Catatan**
   - Saat menekan **Tolak**, admin dapat mengisi **Alasan penolakan (opsional, maks. 400 karakter)**—misalnya *"foto kurang jelas"* atau *"lokasi duplikat"*. Alasan tersebut tersimpan di database dan langsung tampil kepada kontributor di halaman `/me/submissions`.
4. **Menandai Hambatan Selesai**
   - Untuk hambatan sementara yang sudah diperbaiki sebelum masa aktifnya habis, admin dapat menekan tindakan penyelesaian agar peringatan ditutup dan skor lokasi kembali normal.

---

## 4. Ringkasan Halaman Aplikasi

| Rute | Nama Halaman | Fungsi Utama |
|---|---|---|
| `/` | Beranda | Pengenalan produk, simulasi profil aksesibilitas, dan akses cepat ke fitur utama |
| `/map` | Peta Aksesibilitas | Eksplorasi lokasi per profil, filter, pencarian, *blind spot heatmap* |
| `/places/[id]` | Detail Lokasi | Skor efektif, rincian kategori A–F, hambatan aktif (+ bukti foto), Mode Suara, simulator dampak, PDF, dan form lapor hambatan berfoto |
| `/places/[id]/contribute` | Penilaian Checklist | Formulir 17 kriteria A1–F2 dan asisten AI Auto-Audit foto |
| `/places/new` | Ajukan Lokasi Baru | Pendaftaran fasilitas publik baru beserta penentuan titik peta |
| `/route` | Perencana Rute | Rute multi-titik ramah disabilitas, titik awal GPS (*Lokasi saya*), pintasan suara 1 kalimat, dan deteksi hambatan koridor |
| `/scanner` | Live AR Scanner | Deteksi hambatan lingkungan melalui kamera perangkat |
| `/me/submissions` | Kontribusi Saya | Pelacakan status moderasi, thumbnail foto, alasan penolakan, dan progres `trustLevel` |
| `/admin` | Panel Moderasi Admin | Tinjauan data/foto, persetujuan/penolakan dengan alasan, dan penyelesaian hambatan |
| `/login`, `/register` | Autentikasi | Masuk dan pendaftaran akun kontributor |

---

## 5. Catatan Validasi, Keamanan & Transparansi

- **Human-in-the-Loop:** AI Auto-Audit hanya memberikan **saran**, tidak pernah mengubah skor atau memublikasikan data secara otomatis tanpa persetujuan kontributor dan moderasi admin.
- **Anti-Spam & Perlindungan Kuota:** Sistem menerapkan *rate limit* untuk pengiriman checklist (10/jam), pengajuan lokasi (5/hari), laporan hambatan (10/hari), AI Auto-Audit foto (15/jam per pengguna), dan AR Scanner AI (30/menit per IP dengan *fallback* radar lokal).
- **Validasi Input & Rute:** Pengajuan lokasi menolak koordinat kosong atau `(0, 0)` (*Null Island*) di sisi browser maupun server. Rute dinamis (`/places/[id]` dan `/places/[id]/contribute`) menampilkan halaman 404 berbahasa Indonesia bila ID tidak ditemukan atau lokasi belum disetujui.
- **Keamanan Bukti Foto:** Lampiran foto laporan hambatan dikompresi otomatis di sisi browser (JPEG maks. 960 px) dan divalidasi ketat di sisi server—hanya menerima format gambar aman (`JPEG`, `PNG`, `WEBP`) dengan batas ukuran ~300 KB serta menolak format berisiko seperti `SVG`.
- **Keselamatan Asisten Suara AR:** Peringatan pada mode *Menyeberang* dibatasi maks. 15 kata dan disaring agar tidak pernah mengeluarkan perintah menyeberang mutlak.
- **Kontrol Akses Server-Side:** Seluruh halaman dan Server Action sensitif memverifikasi autentikasi serta peran pengguna (`CONTRIBUTOR` / `ADMIN`) di sisi server.
- **Transparansi Skor:** Skor AksesKu bersumber dari kontribusi masyarakat yang dimoderasi admin dan **bukan merupakan sertifikasi resmi aksesibilitas bangunan**.
