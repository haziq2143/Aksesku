# Product Backlog (P1 & P2) — AksesKu

Dokumen ini mencatat fitur yang sengaja ditunda dari MVP P0 sesuai aturan scope di `docs/PRD.md` §6 dan `docs/CONTEXT.md` §4, agar alur inti (`peta → detail → kontribusi → moderasi → skor`) selesai stabil, aman, dan teruji lebih dulu.

---

## P1 — Pengembangan Berikutnya (Setelah P0 Stabil & Live)

1. **Laporan Hambatan & Fasilitas Rusak (`IssueReport`):**
   - Kontributor dapat melaporkan hambatan spesifik di lokasi (mis. *guiding block* terputus/mengarah ke lubang, lift sedang rusak, ramp terhalang parkir) dengan status `PENDING`.
   - Dimoderasi admin di `/admin`; setelah disetujui, tampil sebagai **Peringatan Hambatan Aktif** di `/places/[id]` dan otomatis ikut dibacakan oleh fitur **Bacakan rincian (Mode Suara)** sebelum pengguna berangkat.
2. **Foto Bukti per Kriteria (`SubmissionPhoto`):**
   - Unggah foto opsional tertaut ke kode kriteria spesifik (bukan pengali bobot otomatis semua 17 item), dengan validasi MIME/isi file/ukuran di server, penghapusan EXIF, dan aturan privasi tanpa wajah tanpa izin.
3. **Klaster Marker Peta:**
   - Aktivasi marker clustering di Leaflet ketika jumlah lokasi publik melebihi 50 titik.
4. **Dashboard Statistik Admin Lanjutan & Impor OSM Terkurasi:**
   - Grafik pertumbuhan kontribusi dan utilitas impor OSM tambahan dengan atribusi resmi (tetap tanpa skor rekaan dari tag OSM).

---

## P2 — Visi Jangka Panjang (Di Luar Target Kompetisi)

1. **Navigasi Rute Ramah Disabilitas & Panduan Indoor:**
   - Integrasi routing pejalan kaki berbasis hambatan terverifikasi dan eksplorasi teknologi presisi dalam gedung (mis. peta indoor lantai-per-lantai / BLE beacon) bekerja sama dengan pengelola gedung dan komunitas disabilitas — tidak dilakukan lewat GPS browser biasa demi faktor keselamatan.
2. **Lapisan Ramah Sensori & Rekomendasi Waktu Kunjungan:**
   - Observasi tingkat kebisingan, keramaian, dan pencahayaan per slot waktu yang dimoderasi (terpisah dari skor aksesibilitas fisik).
3. **Mode Kontras Tinggi & Pengaturan Ukuran Teks Lanjutan.**
4. **Ekspor Laporan PDF/CSV** untuk masukan terstruktur kepada pengelola fasilitas publik.
5. **Validasi Lapangan & Pengujian Checklist Bersama Komunitas Disabilitas** serta verifikasi ukuran teknis terhadap peraturan bangunan resmi.
