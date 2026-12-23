# Q&A Juri AksesKu

> **Catatan status:** Draf ini disusun selaras dengan kondisi branch **`main` per 21 Desember 2026** (MVP P0, hardening H7/H8, dan impor OSM nasional 38 provinsi). Jika fitur tambahan P1 (seperti panduan suara atau laporan fasilitas rusak) diputuskan masuk ke `main`, tambahkan poin Q&A terkait sebelum presentasi. Hindari klaim komparatif terhadap produk lain sebelum diverifikasi, dan tandai standar ukuran teknis yang belum dicek ke regulasi resmi sebagai `perlu verifikasi`.

---

## 1. Bagaimana skor aksesibilitas dihitung?
AksesKu memakai 17 kriteria terstandar (`A1-F2`, total bobot dasar `100`) yang dibagi ke 6 kategori: Akses masuk (`25`), Pergerakan (`20`), Toilet (`20`), Navigasi dan informasi (`20`), Parkir dan drop-off (`10`), serta Layanan pendukung (`5`).
- Setiap jawaban bernilai `YES = 1`, `PARTIAL = 0,5`, `NO = 0`, sedangkan `UNKNOWN` **dikeluarkan** dari pembilang dan penyebut.
- Konsensus per item dihitung rata-rata tertimbang dari seluruh kontribusi berstatus **`APPROVED`**. Pada MVP P0 semua kontributor berbobot sama (`1.0`); fitur bobot lanjutan dan peluruhan umur data >12 bulan sudah disiapkan lewat feature flag di `src/config/scoring.ts`.
- Nilai item kemudian dikalikan **bobot dasar × multiplier profil** (dengan override khusus `B2` dan `D1` untuk tunanetra, serta `D3` untuk tuli) untuk menghasilkan skor `0-100` bagi 4 profil: **Kursi roda**, **Tunanetra**, **Tuli**, dan **Lansia**.
- Di UI, angka dibulatkan ke bawah (`toDisplayScore`) setelah 2 desimal agar angka tampil tidak pernah melewati ambang label (mis. `79.99` tetap tampil `79`, berlabel `Cukup aksesibel`). Detail dan contoh hitung tangan tersedia di `docs/SCORING.md`.

---

## 2. Bagaimana data fasilitas dan kontribusi divalidasi?
Validasi dilakukan berlapis di sisi server (validasi browser hanya untuk kenyamanan UX):
- **Payload dan query:** seluruh form (registrasi, pengajuan lokasi, checklist 17 item, moderasi) dan query publik `GET /api/places` divalidasi **Zod** di server (rentang koordinat, kategori aktif, kode kriteria valid, minimal 1 jawaban non-`unknown`, batas `limit`/`page`/`bbox`).
- **Moderasi sebelum tayang:** setiap pengajuan lokasi baru dan kontribusi checklist masuk berstatus **`PENDING`** dan tidak memengaruhi peta atau skor publik sampai disetujui **`ADMIN`**.
- **Impor data fasilitas (OpenStreetMap):** skrip `scripts/import-seed-locations.ts` memvalidasi CSV beserta manifest provenance (`source_url`, `verified_by`, `verified_at`, identitas unik `(osmType, osmId)`), menolak URL atau teks placeholder, **tidak pernah menimpa data lapangan (`FIELD`) milik pengguna**, dan **tidak membuat skor** untuk lokasi impor.

---

## 3. Bagaimana AksesKu mencegah spam, manipulasi skor, dan duplikasi?
- **Autentikasi teruji:** Auth.js v5 (`next-auth`) dan hash password `bcryptjs` (menolak password >72 byte UTF-8). Pengunjung/tamu hanya bisa membaca data publik.
- **Moderasi admin:** tidak ada kontribusi pengguna yang langsung mengubah skor tanpa persetujuan admin. Admin juga melihat peringatan kedekatan lokasi duplikat saat meninjau pengajuan tempat baru.
- **Rate limiting berbasis PostgreSQL:** maksimal **10 checklist/jam/user** dan **5 pengajuan lokasi/hari/user** (`src/server/submissions/rate-limit.ts`), aman untuk deployment serverless multi-instance (tidak mengandalkan memori lokal).
- **FR-09 (1 kontribusi aktif per user per lokasi):** dikunci secara atomik di database menggunakan `SELECT ... FOR UPDATE` dan *partial unique index* `Submission_userId_placeId_active_key`. Revisi baru otomatis mengubah submission aktif lama menjadi `SUPERSEDED` (riwayat tetap tersimpan) dan langsung menghitung ulang skor bila submission lama sebelumnya `APPROVED`.

---

## 4. Mengapa bobot dan multiplier dipilih seperti ini?
- Bobot dasar menempatkan **Akses masuk (`25`)** sebagai gerbang utama, diikuti hambatan inti di dalam gedung (**Pergerakan**, **Toilet**, **Navigasi dan informasi** masing-masing `20`), lalu **Parkir (`10`)** dan **Layanan pendukung (`5`)**.
- Multiplier memungkinkan satu fasilitas dinilai relevan sesuai kebutuhan masing-masing kelompok. Misalnya `D1` (*guiding block*) dan `B2` (tombol lift taktil/braille) menjadi bobot utama (`2.0`) bagi **Tunanetra**, sedangkan `D3` (informasi visual layanan) menjadi bobot utama (`2.0`) bagi **Tuli**.
- Seluruh angka disimpan di satu file (`src/config/scoring.ts`) sehingga mudah dikalibrasi bersama komunitas disabilitas dan pakar tanpa mengubah logika mesin skor.
- **Catatan kejujuran:** skor AksesKu **bukan sertifikasi resmi**. Angka ukuran teknis standar (seperti lebar pintu minimum atau kemiringan ramp) **perlu verifikasi** ke regulasi resmi sebelum dijadikan klaim standar formal.

---

## 5. Bagaimana sistem menangani data yang belum cukup atau kosong?
Prinsip utama AksesKu adalah **jujur terhadap keterbatasan data**:
- Jika suatu lokasi belum punya kontribusi `APPROVED` (termasuk seluruh **175.489 lokasi hasil impor OSM** yang belum dinilai), skor bernilai `null` dan tampil sebagai **`Data belum tersedia`**. Sistem tidak pernah menebak atau mengarang skor dari tag OSM.
- Jika data ada tetapi **kelengkapan < 40%** (< 7 dari 17 item terjawab) **atau** **kontributor < 2 orang**, sistem tetap menampilkan skor yang terhitung dengan lencana **`Data terbatas`**.
- Setiap tampilan skor wajib menyertakan **jumlah kontributor**, **persentase kelengkapan**, dan **tanggal pembaruan terakhir**.
- Data simulasi pada halaman Beranda dipisahkan di `public/mock/places.json` dan dilabeli jelas sebagai **"Data contoh (simulasi)"**.

---

## 6. Bagaimana arsitektur, keamanan autentikasi, dan pemisahan role dijaga?
- **Satu aplikasi full-stack Next.js App Router, TypeScript, Prisma, dan PostgreSQL** (tanpa backend terpisah) dengan pemisahan layer yang jelas: `ScoreService` adalah modul domain murni, dan Prisma hanya boleh diimpor di kode server.
- **Otorisasi berlapis:** `src/proxy.ts` (pengganti `middleware.ts` di Next.js 16) menjaga akses rute sebagai lapis pertama, namun setiap Server Action tetap memanggil `requireUser()` atau `requireRole("ADMIN")` secara eksplisit di server.
- **Hardening keamanan (`docs/SECURITY_AUDIT.md`):** header keamanan (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `poweredByHeader: false`), *dummy bcrypt verify* untuk mengurangi risiko *user enumeration* lewat waktu respons login, escaping HTML marker peta (`pin-html.ts`), dan penanganan race condition registrasi (`P2002` menjadi `CONFLICT`).
- **Risiko residual yang dicatat jujur:** rate limit khusus login/API publik (melalui WAF platform atau Redis), kebijakan CSP, lockout login, serta `npm audit` masuk agenda penguatan sebelum trafik publik besar.

---

## 7. Bagaimana peta tetap cepat saat memuat 175.489 lokasi dari 38 provinsi?
- **Server-side grid clustering:** untuk `zoom <= 11` (tanpa query pencarian/skor minimum), PostgreSQL mengelompokkan lokasi ke dalam sel grid sesuai level zoom (`step = 360 / 2^(zoom+1)` derajat). Browser hanya menerima ratusan bubble cluster dan marker tunggal, bukan 175 ribu pin sekaligus.
- **Viewport `bbox` dan batas `limit`:** untuk `zoom >= 12`, API hanya mengirim lokasi dalam area pandang dengan batas `limit` (default 100, maks. 500) dan menandai `meta.truncated` bila terpotong.
- **Pencarian nasional cepat:** kolom `Place.name` memakai indeks **GIN trigram (`pg_trgm`)** di PostgreSQL sehingga pencarian lintas 38 provinsi (mis. `"masjid"`) tetap responsif, dipadukan paginasi daftar (**"Muat lebih banyak"**).

---

## 8. Bagaimana aksesibilitas web AksesKu sendiri?
- **Tidak hanya mengandalkan warna:** setiap status skor memakai kombinasi **warna WCAG AA, bentuk ikon berbeda, dan teks label**.
- **Navigasi keyboard dan screen reader:** skip link ke `<main>`, fokus visual jelas (`:focus-visible`), `ProfileSwitcher` memakai pola `role="radiogroup"` dengan panah/Home/End, marker peta memiliki `role="button"`/`aria-label`, penutupan panel/legenda dengan `Escape` disertai pemulihan fokus, `aria-live` untuk pengumuman status, serta **daftar teks alternatif** yang setara dengan peta.
- **Fisik dan gerak:** target sentuh utama dinaikkan ke `44px` (`min-h-11`), form checklist menggunakan `fieldset`/`legend` dengan radio besar, dan `prefers-reduced-motion` dihormati.
- **Status jujur:** audit kode telah dilakukan (`docs/A11Y_CHECKLIST.md`); pengujian manual lintas ukuran layar (`360px`/`320px`), zoom `200%`, pembaca layar (NVDA/VoiceOver), dan Lighthouse/axe sedang dilengkapi untuk perbaikan akhir sebelum pengumpulan.

---

## 9. Apa batasan MVP saat ini dan rencana pengembangan selanjutnya?
**Batasan MVP P0 (sengaja dikunci agar stabil):**
- Belum mencakup navigasi rute *turn-by-turn*, aplikasi mobile native, ekspor PDF/CSV, lapisan sensori/waktu kunjungan, maupun penilaian foto otomatis berbasis AI.
- Belum berupa sertifikasi resmi bangunan.

**Rencana tahap berikutnya (P1 / pasca-MVP):**
1. **Bukti foto (`SubmissionPhoto`)** dengan validasi MIME/ukuran dan object storage aman, lalu aktivasi bobot kontributor lanjutan (`1.5`/`2.0`) dan peluruhan umur data >12 bulan.
2. **Laporan fasilitas rusak (`IssueReport`)** untuk perubahan kondisi mendadak (mis. lift atau ramp sementara rusak).
3. **Kalibrasi bobot** bersama komunitas penyandang disabilitas dan pakar aksesibilitas, serta penguatan keamanan operasional (rate limit login/API publik via Redis/WAF, CSP, pemulihan akun).
