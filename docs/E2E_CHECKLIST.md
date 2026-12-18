# Checklist Uji End-to-End (E2E) — AksesKu

Dokumen uji manual menyeluruh untuk memverifikasi seluruh alur wajib P0 sebelum rilis produksi dan pengumpulan lomba.

---

## Prasyarat Uji
- Database PostgreSQL berjalan, `npm run db:migrate`, `npm run db:seed`, dan lokasi uji (`npm run db:seed:demo` atau `npm run data:import`) sudah masuk.
- Aplikasi berjalan (`npm run dev` lokal atau URL produksi Vercel).
- Tersedia akun **Admin** (dari `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD`) dan 2 akun **Kontributor** baru.

---

## 1. Alur Pengunjung (Tanpa Login)

- [ ] Buka `/` (Landing Page): hero, dropdown profil & kategori, serta pratinjau peta tampil tanpa error console.
- [ ] Pilih profil & kategori di hero → klik **Cari lokasi** → masuk ke `/map?profile=...&category=...`.
- [ ] Di `/map`: marker lokasi `APPROVED` muncul dengan bentuk + warna WCAG AA; atribusi `© OpenStreetMap contributors` terlihat.
- [ ] Ganti 4 profil (`Kursi roda`, `Tunanetra`, `Tuli`, `Lansia`) di rail kiri → skor, bentuk, warna pin, dan urutan daftar berubah sesuai profil.
- [ ] Cari nama tempat lewat kolom cari (dan pintasan keyboard `/`) → hasil tersaring dan jumlah hasil diumumkan (`aria-live`).
- [ ] Klik salah satu tempat → peta memusat, kartu inspector kanan atas muncul; tekan `Esc` → inspector menutup.
- [ ] Buka halaman detail `/places/[id]` → tampil skor profil aktif, perbandingan 4 profil, batang kategori `A–F` beserta `(answered/total item)`, daftar *Yang perlu diperhatikan*, jumlah kontributor, kelengkapan, tanggal pembaruan, dan disclaimer *"bukan sertifikasi resmi"*.
- [ ] Klik **Buka arah di Google Maps** → membuka tab baru dengan koordinat lokasi yang benar.
- [ ] Uji **Mode suara** (`Alt + S` atau tombol di header/rail) dan tombol **Bacakan ringkasan / rincian** → suara Bahasa Indonesia keluar dan tombol **Diam / Hentikan suara** menghentikan audio seketika.

---

## 2. Alur Kontributor (Daftar → Login → Checklist & Tambah Lokasi)

- [ ] Buka `/register` → isi nama, email, kata sandi (min 8 karakter) → berhasil diarahkan ke `/login?registered=1` dengan banner sukses.
- [ ] Uji daftar ulang email yang sama → ditolak dengan pesan konflik per field (`Email ini sudah terdaftar`).
- [ ] Masuk di `/login` dengan akun kontributor baru → header menampilkan nama user dan menu `Kontribusi saya` (tanpa menu `Moderasi`).
- [ ] Buka `/places/[id]/contribute` → panduan `Ya / Sebagian / Tidak / Tidak tahu`, progres *sticky* (`0 dari 17 terisi`), dan 6 kategori `A–F` tampil rapi.
- [ ] Coba kirim tanpa satu pun jawaban non-`Tidak tahu` → ditolak dengan pesan validasi yang jelas dan input tetap tersimpan.
- [ ] Isi beberapa item (`A1=Ya`, `C1=Ya`, `D1=Tidak`, `D3=Sebagian`) + catatan → klik **Kirim penilaian** → tampil konfirmasi berstatus **Menunggu moderasi**.
- [ ] Cek `/me/submissions` → kontribusi tampil dengan lencana **Menunggu moderasi** (`pending`).
- [ ] Cek `/map` & `/places/[id]` → skor publik **belum berubah** sebelum disetujui admin.
- [ ] Buka `/places/new` → klik peta (dan coba tombol **Gunakan lokasi saya**) → kirim pengajuan lokasi baru → tampil di `/me/submissions` sebagai **Menunggu moderasi**, dan **belum tampil** di `/map` publik.

---

## 3. Alur Admin (Moderasi → Recalculate Skor)

- [ ] Keluar, lalu masuk di `/login` menggunakan akun **Admin**.
- [ ] Buka `/admin` → tab **Kontribusi** dan tab **Lokasi** menampilkan item `PENDING` urut terlama dulu.
- [ ] Di tab **Kontribusi**, periksa daftar jawaban vs konsensus saat ini → klik **Setujui & perbarui skor** → toast *"Penilaian disetujui. Skor diperbarui."* muncul dan item hilang dari antrean tanpa reload.
- [ ] Buka `/map` & `/places/[id]` lokasi tersebut → skor keempat profil kini langsung terhitung dan tampil bersama lencana **Data terbatas** (bila baru 1 kontributor).
- [ ] Di tab **Lokasi**, periksa pengajuan lokasi baru (cek apakah banner peringatan duplikat `< 100 m` muncul bila koordinatnya dekat lokasi aktif) → uji **Tolak** (pastikan konfirmasi muncul dulu) dan **Setujui lokasi** (lokasi baru muncul di `/map` dengan status jujur **Data belum tersedia**).

---

## 4. Kasus Tepi & Keamanan Wajib

- [ ] **Tamu dilarang berkontribusi:** akses langsung `/places/new`, `/places/[id]/contribute`, `/me/submissions`, `/admin` saat belum login → diarahkan ke `/login?callbackUrl=...`.
- [ ] **Non-admin ditolak ke `/admin`:** akses `/admin` saat login sebagai `CONTRIBUTOR` → ditolak (`403` / halaman akses ditolak).
- [ ] **Data kosong jujur:** lokasi tanpa kontribusi `APPROVED` menampilkan `score = null`, **Data belum tersedia**, bukan skor `0` atau skor rekaan.
- [ ] **FR-09 anti-skor-yatim:** kontributor yang sudah punya kontribusi `APPROVED` mengirim revisi baru (`PENDING`), lalu admin **menolak** revisi baru tersebut → skor lama dari kontribusi `APPROVED` tetap utuh dan tidak hilang! Jika admin **menyetujui** revisi baru → kontribusi lama berubah menjadi **Digantikan** (`superseded`, riwayat tetap ada di `/me/submissions`) dan skor dihitung ulang dari revisi baru.
- [ ] **Lokasi `PENDING` tidak bocor:** lokasi berstatus `PENDING` tidak muncul di `GET /api/places`, dan `/places/[idPending]` mengembalikan `404` bagi tamu/kontributor lain (hanya bisa dilihat pembuatnya & admin).
- [ ] **Rate limit:** pengiriman melebihi batas (10 submission/jam atau 5 lokasi/hari) mengembalikan pesan error rate limit yang ramah.
