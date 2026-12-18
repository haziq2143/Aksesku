# Q&A Juri — AksesKu

Kumpulan jawaban ringkas, jujur, dan berbasis implementasi nyata untuk sesi tanya-jawab presentasi 10 menit.

---

### 1. Bagaimana skor dihitung, dan mengapa tidak satu skor saja untuk semua orang?
Satu tempat bisa sangat nyaman bagi pengguna kursi roda (ada ramp & lift), tetapi menyulitkan tunanetra (tidak ada *guiding block* dan tombol lift tanpa braille/suara). AksesKu menghitung **konsensus per item** dari 17 kriteria (A–F, total bobot dasar 100) lalu mengalikan tiap item dengan **multiplier profil** — termasuk override khusus `D1` & `B2` (`×2,0`) untuk tunanetra dan `D3` (`×2,0`) untuk tuli. Seluruh rumus berada di modul domain murni `ScoreService.ts` dengan **47 unit test Vitest** yang mencakup hitungan tangan, data kosong, `UNKNOWN`, dan batas label.

### 2. Bagaimana data divalidasi sebelum tampil ke publik?
Ada 3 lapis validasi:
1. **Validasi payload di server (Zod):** menolak kode kriteria tak dikenal, menolak checklist yang semuanya `Tidak tahu`, membatasi panjang teks, dan memvalidasi koordinat.
2. **Moderasi admin wajib:** setiap kontribusi checklist dan pengajuan lokasi baru masuk berstatus `PENDING` sehingga tidak langsung mengubah peta atau skor publik.
3. **Alat bantu moderasi:** di `/admin`, admin dapat membandingkan jawaban baru dengan nilai konsensus saat ini, serta mendapat peringatan otomatis bila ada lokasi aktif lain dalam radius `< 100 meter` untuk mencegah duplikat.

### 3. Bagaimana mencegah spam, manipulasi skor, atau kontribusi ganda dari orang yang sama?
- **Autentikasi & otorisasi server:** kontribusi wajib login (`requireUser()`), moderasi wajib `ADMIN` (`requireRole("ADMIN")` di setiap Server Action, bukan hanya menyembunyikan tombol).
- **Rate limiting berbasis PostgreSQL** (aman di serverless multi-instance Vercel): maksimal 10 pengiriman checklist/jam/user dan 5 pengajuan lokasi/hari/user.
- **FR-09 (1 kontributor = 1 kontribusi aktif per lokasi, anti skor yatim):** saat user mengirim revisi baru, hanya draft `PENDING` sebelumnya yang menjadi `SUPERSEDED`; kontribusi `APPROVED` lama tetap utuh hingga revisi baru disetujui admin (jika revisi ditolak, skor sah tidak hilang). Seluruh riwayat tetap tersimpan.

### 4. Mengapa bobot 17 kriteria dipilih seperti itu? Apakah sudah standar resmi?
Bobot dirancang sebagai *baseline* proporsional (total 100) berdasarkan kebutuhan 4 persona: Akses masuk (`25`), Pergerakan (`20`), Toilet (`20`), Navigasi/informasi (`20`), Parkir (`10`), dan Layanan (`5`). Kami bersikap transparan: **skor AksesKu bukan sertifikasi resmi bangunan**, dan detail ukuran teknis (seperti batas sentimeter pintu/kemiringan ramp) **perlu verifikasi ke acuan resmi** serta uji bersama komunitas disabilitas pada tahap pengembangan lanjut.

### 5. Bagaimana sistem menangani data yang belum cukup atau tempat yang baru sedikit dinilai?
- Jika belum ada kontribusi `APPROVED`, skor **tidak pernah dikarang** (termasuk untuk data OSM/seed) — sistem menampilkan **"Data belum tersedia"**.
- Jika kelengkapan `< 40%` atau jumlah kontributor `< 2`, sistem menampilkan lencana **"Data terbatas"** beserta penjelasannya.
- Setiap skor wajib disertai jumlah kontributor, persentase item terisi, tanggal pembaruan `APPROVED` terakhir, dan **kelengkapan per kategori (`answered/total item`)** agar skor tidak menyesatkan.

### 6. Bagaimana penyandang tunanetra bisa menggunakan aplikasi berbasis peta ini?
AksesKu dibangun dengan dua lapis aksesibilitas:
1. **Standar Screen Reader & Keyboard (WCAG AA):** tautan *"Lewati ke konten"*, tautan *"Lewati peta ke daftar tempat"*, alternatif daftar teks 100% setara peta (tunanetra tidak perlu menyentuh pin visual), `aria-live` saat profil/tempat berubah, font **Atkinson Hyperlegible**, 20/20 pasangan kontras AA, dan 5 bentuk ikon unik (tidak pernah hanya warna).
2. **Mode Suara bawaan web (`Web Speech API` `id-ID`):** tombol opt-in `"Mode suara"` (`Alt + S`) di semua halaman dan tombol `"Bacakan ringkasan / rincian"` yang langsung membacakan skor, 6 kategori A–F, dan daftar hambatan dalam Bahasa Indonesia.

### 7. Mengapa belum ada navigasi turn-by-turn di dalam web (misalnya memandu tunanetra menyeberang atau mencari toilet di dalam gedung)?
Itu keputusan sadar demi **keselamatan pengguna dan fokus MVP**. Akurasi GPS browser meleset 5–15 meter di luar ruang dan 20–50 meter di dalam gedung, sehingga memandu penyeberangan atau rintangan fisik secara *real-time* lewat GPS web berisiko membahayakan keselamatan. Karena itu, AksesKu menyerahkan navigasi jalan ke aplikasi peta resmi lewat tombol **"Buka arah di Google Maps"**, sementara AksesKu fokus memberikan *briefing* aksesibilitas & daftar hambatan yang terverifikasi sebelum pengguna berangkat. Pelaporan hambatan mendadak (`IssueReport`) dan riset navigasi indoor/BLE tercatat rapi di `docs/BACKLOG.md`.
