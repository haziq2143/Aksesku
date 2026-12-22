# Laporan Temuan QA dan Daftar Celah Pekerjaan AksesKu

**Tanggal pengujian:** 22 Desember 2026  
**Branch acuan:** `docs/day9-scoring-qna` (berbasis `main` commit `5b55acf`, PR #7)  
**Lingkup uji:**
1. Pengujian browser *read-only* pada `http://localhost:3000` dengan data lokal OpenStreetMap 38 provinsi (`175.489` tempat, tanpa skor awal).
2. Pengujian browser E2E alur tulis (`E2E-06` s.d. `E2E-13` dan revisi `FR-09`) menggunakan akun uji sementara `@example.test` dan 2 pengajuan lokasi uji sementara. Seluruh data uji sementara sudah dihapus kembali dan baseline database lokal terverifikasi tepat `places=175489`, `submissions=0`, `answers=0`, `scores=0`, `users=1`, `admins=1`.
3. Audit **Zoom `200%`** (`640x400` CSS viewport, setara desktop `1280x800` pada zoom `200%`) pada 9 rute utama.
4. Audit **Lighthouse Accessibility** (preset Desktop dan Mobile) pada 5 rute publik (`halaman Beranda`, `/map`, `/places/[id]`, `/login`, `/register`).
5. Validasi manual pengguna beserta pengecekan tambahan **`D1-D4`** (tampilan mobile `360x800` dan `320x568` pada 4 rute login, verifikasi zoom peta desktop, navigasi keyboard-only `1280x800`, serta audit kode `prefers-reduced-motion`).

**Viewport yang diuji:**
- Desktop (`1280x800`)
- Zoom `200%` (`640x400` dari `1280x800`)
- Mobile (`360x800`)
- Mobile sempit (`320x568`, acuan WCAG 1.4.10 Reflow)

**Hasil pemeriksaan dasar yang lulus:**
- `0` horizontal overflow (`scrollWidth` tidak melebihi lebar layar) di seluruh halaman dan ukuran layar yang diuji (`1280x800`, `640x400`, `360x800`, dan `320x568`).
- `0` console error pada seluruh rute yang diuji (baik *read-only*, E2E alur tulis, maupun zoom `200%`).
- Pengalihan tamu (guest redirect) dari `/admin` dan `/places/new` menuju `/login?callbackUrl=...` berjalan benar.
- Pencarian nasional `"masjid"` di `/map` menampilkan `32.288` hasil dan tombol `"Muat lebih banyak"` menambah hasil dengan benar.
- Halaman detail fasilitas OSM (`/places/[id]`) menampilkan label sumber `"OpenStreetMap (impor OSM)"`, status `"Data belum tersedia"`, ringkasan 4 profil, dan rincian kategori `A-F`.
- Seluruh alur tulis P0 (`E2E-06` s.d. `E2E-13`, termasuk peringatan duplikat `< 100 m`, pembaruan skor 4 profil, dan pencabutan skor instan `FR-09`) lulus di browser dengan persistensi PostgreSQL nyata.

---

## 1. Tabel Ringkasan Temuan dan Cakupan Tampilan

| Kode | Tingkat | Temuan | Desktop `1280x800` | Zoom `200%` (`640x400`) | Mobile `360x800` | Mobile sempit `320x568` |
|---|---|---|---|---|---|---|
| `T1` | Tinggi | `bbox` peta melewati batas `180` derajat memicu error `400` dan `"Gagal memuat lokasi"` | Terdampak (mulai `60%` di layar lebar, `<= 40%` di `1280px`) | Terdampak | Terdampak | Terdampak |
| `T2` | Tinggi | Navigasi halaman Beranda hilang di layar mobile tanpa tombol hamburger | Aman | Terdampak (`< 768px`) | Terdampak | Terdampak |
| `T3` | Tinggi | Legenda peta menumpuk tombol kontrol dan cluster (desktop juga tanpa tombol tutup) | Terdampak | Terdampak | Terdampak | Terdampak |
| `T4` | Tinggi | Kartu simulasi `Tempat Contoh 1` di halaman Beranda menutupi tombol peta | Aman | Terdampak | Terdampak | Terdampak |
| `S1` | Sedang | Panel hero `/login` dan `/register` mendorong form ke luar layar awal | Aman (berdampingan) | Terdampak (`h1` di `y=808`) | Terdampak | Terdampak |
| `S2` | Sedang | Area kanvas peta `/map` terlalu sempit karena header, filter, dan kontrol menumpuk | Aman | Sangat sempit (`~44-57px`) | Agak padat | Sangat sempit |
| `S3` | **Lulus (Koreksi)** | Skip link `"Lewati ke konten"` saat `Tab` pertama pada fresh load | **Bekerja** | Belum diuji | Belum diuji | Belum diuji |
| `S4` | Sedang | Target sentuh di bawah `44px` pada kontrol halaman Beranda, `/login`, dan GPS peta | Tidak relevan (mouse) | Perlu dicek | Terdampak | Terdampak |
| `S5` | Sedang | Form `/login` dan `/register` sempat tampil kosong sesaat saat pindah halaman | Terdampak | Terdampak | Terdampak | Terdampak |
| `S6` | Sedang | Halaman `403` kontributor di `/admin` tampil teks polos dan membocorkan info admin | Terdampak | Terdampak | Terdampak | Terdampak |
| `S7` | Sedang | Bar progres sticky di `/places/[id]/contribute` memakan tinggi layar pada layar pendek / zoom `200%` | Aman | Terdampak (`200/400px`) | Ringan (`270/800px`, `33,8%`) | Terdampak (`270/568px`, `47,5%`) |
| `S8` | Rendah (diturunkan dari Sedang) | Kontras eyebrow kuning (`#ffb703`) di atas latar `#0e5a6b` pada `AuthVisual` sebesar `4,46:1` (`< 4,5:1`) | Terdampak (Lighthouse) | Terdampak | Terdampak | Terdampak |
| `S9` | Sedang | Sidebar `/map` desktop (`1280x800`) memotong tombol `"Keluar (...)"` di tampilan awal (bisa di-scroll) | Terdampak | Tidak relevan (layout mobile) | Tidak relevan | Tidak relevan |
| `S10` | Sedang | Tombol `Keluar` menuju halaman konfirmasi bawaan Auth.js berbahasa Inggris (mode gelap) | Terdampak | Terdampak | Terdampak | Terdampak |
| `S11` | Sedang | Struktur heading `/map` tidak berurutan (desktop `<h1>` ke `<h3>`, mobile `<h1>` `display: none`) | Terdampak (Lighthouse `99`) | Terdampak (`h1` `hidden`) | Terdampak (`h1` `hidden`) | Terdampak (`h1` `hidden`) |
| `S12` | Sedang | Navigasi bottom sheet `/map` salah label (`"Tutup"` malah membuka penuh) dan seluruh header memicu siklus 3 tahap | Tidak relevan | Terdampak | Terdampak | Terdampak |
| `R1` | Rendah | Nama tempat OSM bertanda baca (`-`, `.`) muncul paling atas | Terdampak | Terdampak | Terdampak | Terdampak |
| `R2` | Rendah | Teks tombol dan subjudul navbar tidak seragam antar halaman (termasuk navbar Beranda tidak membaca sesi login) | Terdampak | Terdampak | Sebagian | Sebagian |
| `R3` | Rendah | Kata kunci pencarian `q` di `/map` belum disinkronkan ke URL | Terdampak | Terdampak | Terdampak | Terdampak |
| `R4` | Rendah | Spasi dropdown kategori, wrapping label profil, dan opsi `"Tidak tahu"` checklist di layar sempit | Aman | Terdampak (`"Tidak tahu"` wrap 2 baris) | Terdampak (`"Kursi roda"` & `"Tidak tahu"` wrap 2 baris) | Terdampak (`"Tunanetra"` meluber `1,55px`; `"Sebagian"` mepet) |
| `R5` | Rendah | Lingkaran hijau/pin dekoratif `AuthVisual` menabrak teks `"Fasilitas publik"` | Terdampak | Terdampak | Terdampak | Terdampak |
| `R6` | Rendah | Bottom sheet terbuka menutupi atribusi Leaflet/OpenStreetMap | Tidak relevan | Terdampak | Terdampak | Terdampak |
| `R7` | Rendah | Dua tombol hapus (`×`) muncul berdampingan pada input pencarian `/map` (Chromium) | Terdampak | Terdampak | Terdampak | Terdampak |
| `R8` | Rendah | Kartu `"Pengajuan lokasi baru"` berstatus `Disetujui` di `/me/submissions` tidak memiliki tautan ke `/places/[id]` | Terdampak | Terdampak | Terdampak | Terdampak |
| `R9` | Rendah | Baris berstatus `Digantikan` di `/me/submissions` tetap menampilkan tombol `"Perbarui penilaian"` | Terdampak | Terdampak | Terdampak | Terdampak |
| `R10` | Rendah | Label nama aksesibel (`aria-label`) tombol `"Lokasi saya"` (`>= 640px`) dan pin cluster tidak memuat teks yang tampak (WCAG 2.5.3) | Terdampak (GPS & cluster) | Terdampak (GPS & cluster) | Terdampak (cluster; GPS ikon `43x44px`) | Terdampak (cluster; GPS ikon `43x44px`) |
| `R11` | Rendah | Halaman detail `/places/[id]` tidak langsung memuat `?profile=` di URL sampai tab diklik, dan nama panjang terpotong di kartu sidebar `/map` | Terdampak | Perlu dicek | Sebagian | Sebagian |

---

## 2. Temuan Risiko Tinggi

### `T1`: `bbox` peta melewati batas `180` derajat memicu error `400` dan `"Gagal memuat lokasi"`
- **Rute:** `/map`
- **File sumber:** `src/components/map/LeafletMapCanvas.tsx` (baris 95-102)
- **Tampilan terdampak:** Semua tampilan (Desktop, Zoom `200%`, Mobile `360x800`, dan Mobile sempit `320x568`) setiap kali peta di-zoom out cukup jauh atau kanvas melebar melewati batas bujur dunia (`-180` atau `+180`).
- **Maksud bug:** `map.getBounds()` mengirim nilai `getWest()` dan `getEast()` mentah yang bisa melewati garis bujur dunia `-180` atau `+180`. Validasi backend di `/api/places` mewajibkan longitude di rentang `-180` sampai `180`, sehingga permintaan ditolak dengan `HTTP 400 Bad Request` dan UI menampilkan kotak merah `"Gagal memuat lokasi"`. Pada monitor desktop lebar (`1440px` atau `1920px`, zoom browser `100%`), penurunan satu tahap ke `60%` (`zoom 3`) langsung melewati `180` derajat; pada `1280x800` (lebar kanvas peta `~648px`, `east = 174,72` pada `zoom 3`), error muncul mulai `zoom 2` (`40%`, `east = 231,33`) hingga `zoom 0` (`east = 572,34`), serta saat browser di-zoom out (`Ctrl -`).
- **Ekspektasi:** Sebelum dikirim ke `/api/places`, nilai `bbox` dibatasi (*clamp*) ke `[-180, 180]` untuk longitude dan `[-90, 90]` untuk latitude. Peta tetap memuat cluster se-Indonesia tanpa pernah memunculkan error `400` berapa pun tingkat zoom-nya.

### `T2`: Navigasi halaman Beranda hilang di layar mobile tanpa tombol hamburger
- **Rute:** halaman Beranda
- **File sumber:** `src/components/landing/CinematicLanding.tsx` (baris 141-159)
- **Tampilan terdampak:** Mobile `360x800`, Mobile sempit `320x568`, dan Zoom `200%` (`640x400`). Desktop `1280x800` aman.
- **Maksud bug:** Di layar `< 768px`, tautan `Beranda`, `Peta`, dan `Tambah lokasi` disembunyikan (`hidden md:flex`), lalu di `< 640px` tombol `Masuk` ikut disembunyikan (`hidden sm:inline-flex`), tetapi tidak ada tombol menu hamburger pengganti. Pengguna ponsel hanya melihat logo `AksesKu` dan tombol `Gabung`.
- **Ekspektasi:** Di layar kecil tersedia tombol hamburger minimal `44x44px` yang membuka menu berisi `Beranda`, `Peta`, `Tambah lokasi`, `Masuk`, dan `Daftar` (konsisten dengan header halaman lain).

### `T3`: Legenda peta menumpuk tombol kontrol dan cluster
- **Rute:** `/map`
- **File sumber:** `src/components/map/MapLegend.tsx`, `src/components/map/AccessibilityMapExplorer.tsx`
- **Tampilan terdampak:** Desktop `1280x800`, Zoom `200%` (`640x400`), Mobile `360x800`, dan Mobile sempit `320x568`.
- **Maksud bug:** Posisi kartu dan tombol `Legenda` bertabrakan dengan elemen peta lain:
  - Pada Desktop `1280x800`, kartu legenda yang terbuka menutupi sebagian tombol `Lokasi saya` (tumpang tindih `65px`, status DOM `occluded`) serta menimpa 2 cluster besar di Pulau Jawa (`94.519` dan `53.830`) dan marker saat hasil pencarian hanya 1 titik.
  - Pada Zoom `200%` (`640x400`), tombol `Legenda` (`y=261`) menutupi sebagian kecil area kanvas peta yang tersisa bersama tombol GPS dan zoom (`y=258`).
  - Pada Mobile `360x800`, tombol pill `Legenda` menumpuk tombol GPS; saat dibuka, tombol `Tutup legenda` menyentuh tepi bawah kartu filter.
  - Pada Mobile sempit `320x568`, tombol pill `Legenda` menutupi penuh tombol GPS dan menumpuk tombol `Pusatkan ulang` (`~21px`).
- **Ekspektasi:** Tombol maupun panel `Legenda` tidak pernah bertabrakan dengan tombol GPS, `Pusatkan ulang`, atau `Lokasi saya`. Pada desktop, legenda sebaiknya dapat dilipat (tertutup secara default atau berada di sudut aman yang tidak menutup cluster utama).

### `T4`: Kartu simulasi `Tempat Contoh 1` di halaman Beranda menutupi tombol peta di mobile
- **Rute:** halaman Beranda
- **File sumber:** `src/components/landing/CinematicLanding.tsx`
- **Tampilan terdampak:** Mobile `360x800` dan Zoom `200%` (`640x400`, kartu simulasi menutupi separuh kanan peta dan sebagian pin simulasi). Desktop `1280x800` aman.
- **Maksud bug:** Kartu melayang `Tempat Contoh 1` pada pratinjau simulasi peta di layar ponsel berada tepat di atas tombol zoom (`+`/`-`) dan GPS milik peta simulasi, sehingga tombol kontrol tidak dapat diakses.
- **Ekspektasi:** Di layar kecil, kartu detail simulasi diletakkan di bawah peta atau diberi jarak aman sehingga peta beserta tombol kontrolnya tetap bebas disentuh.

---

## 3. Temuan Risiko Sedang dan Koreksi `S3`

### `S1`: Panel hero `/login` dan `/register` mendorong form ke luar layar awal mobile dan zoom `200%`
- **Rute:** `/login`, `/register`
- **File sumber:** `src/app/login/page.tsx`, `src/app/register/page.tsx`, `src/components/auth/AuthVisual.tsx` (baris 16: `min-h-[520px]`)
- **Tampilan terdampak:** Mobile `360x800`, Mobile sempit `320x568`, dan Zoom `200%` (`640x400`, serta layar laptop kecil di bawah `lg`/`1024px`). Desktop `1280x800` aman karena tampil berdampingan.
- **Maksud bug:** Di layar `< 1024px`, panel promo warna hijau-teal tampil di atas form sehingga seluruh viewport awal hanya berisi poster promo. Input `Email` mulai di `y=1095.8` (`360x800`) dan `y=1123.8` (`320x568`), sedangkan `<h1>` di `/register` pada `640x400` mulai di `y=808`.
- **Ekspektasi:** Di mobile dan zoom `200%`, form login atau pendaftaran langsung tampil di bagian atas layar tanpa scroll jauh. Panel promo dipindah ke bawah form, diringkas menjadi banner pendek, atau disembunyikan pada layar kecil.

### `S2`: Area kanvas peta `/map` terlalu sempit di layar ponsel kecil dan zoom `200%`
- **Rute:** `/map`
- **File sumber:** `src/components/map/AccessibilityMapExplorer.tsx`, `src/components/layout/SiteHeader.tsx`
- **Tampilan terdampak:** Mobile `360x800` (agak padat), Mobile sempit `320x568` (sangat sempit), dan Zoom `200%` (`640x400`). Desktop `1280x800` aman.
- **Maksud bug:** Gabungan header (`73px`), kartu filter (`188px` pada `640x400`), pemberitahuan jumlah tempat, tombol `Legenda`/`Lokasi saya`/zoom (`44px`), dan bar bottom sheet (`82px`) menyisakan ruang kanvas peta yang sangat minim:
  - Pada `320x568`, hanya sekitar `138px` (~24% tinggi layar).
  - Pada Zoom `200%` (`640x400`), overlay total mencapai `343px` dari `400px` sehingga hanya menyisakan jalur peta sekitar `44-57px` (~11-14% tinggi layar) yang sebagian besar ikut tertutup kontrol mengambang.
- **Ekspektasi:** Di layar kecil dan tinggi terbatas (zoom `200%`), filter kategori dan profil dibuat lebih ringkas atau dapat dilipat lewat tombol `Filter` sehingga minimal sekitar setengah layar tetap berupa kanvas peta yang nyaman digeser.

### `S3`: Koreksi hasil uji skip link (SUDAH BEKERJA, BUKAN BUG)
- **Rute:** halaman Beranda dan `/map`
- **File sumber:** `src/app/layout.tsx` (baris 53-55), `src/app/globals.css` (baris 157-174)
- **Status:** **Lulus pada Desktop `1280x800`.** Pada pengujian ulang dengan *fresh load* lalu menekan `Tab` satu kali dari awal dokumen, tautan `<a href="#main-content">Lewati ke konten</a>` langsung mendapat fokus dan tampil jelas di pojok kiri atas (`x=16, y=12, 164x48px`) di kedua halaman.

### `S4`: Target sentuh di bawah `44px`
- **Rute:** halaman Beranda, `/login`, dan `/map`
- **File sumber:** `src/components/landing/CinematicLanding.tsx`, `src/components/auth/LoginForm.tsx`, `src/components/map/LeafletMapCanvas.tsx`
- **Tampilan terdampak:** Mobile `360x800` dan Mobile sempit `320x568`.
- **Maksud bug:** Acuan aksesibilitas di `docs/DESIGN.md` menetapkan target sentuh minimal `44x44px`. Teramati beberapa kontrol masih kurang dari batas tersebut:
  - Kedua dropdown `<select>` di hero halaman Beranda memiliki tinggi `24px` (`271x24px` di `360px` dan `231x24px` di `320px`).
  - Tautan `"Daftar sekarang"` di `/login` berukuran `235x37px` di `360px` dan `105x17px` di `320px`.
  - Tombol GPS di peta berukuran `43x44px` (lebar kurang `1px`).
- **Ekspektasi:** Seluruh dropdown, tombol, dan tautan aksi utama memiliki area sentuh minimal `44x44px` (`min-h-11 min-w-11`).

### `S5`: Form `/login` dan `/register` sempat tampil kosong sesaat saat pindah halaman
- **Rute:** `/login` dan `/register`
- **File sumber:** `src/app/globals.css` (baris 422-425), `src/app/login/page.tsx`, `src/app/register/page.tsx`
- **Tampilan terdampak:** Semua tampilan (Desktop `1280x800`, Zoom `200%`, Mobile `360x800`, dan Mobile sempit `320x568`).
- **Maksud bug:** Saat berpindah ke `/login` atau `/register` (termasuk saat tamu di-redirect dari `/admin` atau `/places/new`), panel form sempat tampil putih kosong sebentar sebelum input muncul akibat animasi `.auth-form` yang dimulai dari `opacity: 0` dengan delay `380ms` tanpa batasan ukuran layar.
- **Ekspektasi:** Form langsung terlihat tanpa kedipan kosong atau memakai animasi yang tetap menjaga keterbacaan awal.

### `S6`: Halaman `403` kontributor di `/admin` tampil teks polos dan membocorkan info admin
- **Rute:** `/admin` (saat diakses akun `CONTRIBUTOR`)
- **File sumber:** `src/proxy.ts` (baris 31-36) dan `src/app/admin/page.tsx` (baris 15-32)
- **Tampilan terdampak:** Semua tampilan (Desktop, Zoom `200%`, Mobile).
- **Maksud bug:** Saat pengguna ber-role `CONTRIBUTOR` membuka `/admin`, `src/proxy.ts` mengembalikan `new NextResponse("Halaman ini hanya untuk admin.", { status: 403, headers: { "content-type": "text/plain; charset=utf-8" } })`. Akibatnya, tampilan `EmptyState` ramah pengguna lengkap dengan tombol `"Kembali ke peta"` di `src/app/admin/page.tsx` tidak pernah ter-render. Selain itu, pesan teks tersebut secara eksplisit mengungkap bahwa `/admin` adalah rute khusus admin.
- **Ekspektasi:** Jangan mengungkap keberadaan halaman khusus admin. Pilih salah satu pendekatan yang disepakati tim: (a) halaman `404` (`"Halaman tidak ditemukan"`) bergaya GitHub ber-layout AksesKu, atau (b) tetap `HTTP 403` (selaras dengan `docs/CONTRACT.md`) dengan halaman ber-layout AksesKu berpesan netral (`"Halaman ini tidak dapat diakses."`) plus tombol `"Kembali ke peta"`. *(Catatan koordinasi: perubahan `src/proxy.ts` perlu disetujui tim BE/INT.)*

### `S7`: Bar progres sticky di `/places/[id]/contribute` memakan tinggi layar pada layar pendek / zoom `200%`
- **Rute:** `/places/[id]/contribute`
- **File sumber:** `src/components/submissions/ChecklistForm.tsx` (baris 143-173)
- **Tampilan terdampak:** Zoom `200%` (`640x400`) dan Mobile sempit `320x568` (ringan di Mobile `360x800`; Desktop `1280x800` aman).
- **Maksud bug:** Saat halaman di-scroll ke tengah daftar pertanyaan, header sticky (`73px`) ditambah kartu `"Progres penilaian"` (`sticky top-[72px]`) menumpuk:
  - Pada Zoom `200%` (`640x400`): `73 + 128 = 200px` (`50%` dari tinggi layar).
  - Pada Mobile `360x800`: `73 + 198 = 270px` (`33,8%` dari tinggi layar, tidak terlalu menghalangi namun tetap bisa diringkas).
  - Pada Mobile sempit `320x568`: `73 + 198 = 270px` (`47,5%` dari tinggi layar).
- **Ekspektasi:** Pada layar ber-tinggi pendek (zoom `200%`, `320px`, dan opsional `360px`), kartu progres dibuat jauh lebih ringkas (1 baris tanpa paragraf petunjuk sticky) atau `position: static` agar ruang baca pertanyaan tetap lapang.

### `S8`: Kontras teks eyebrow `AuthVisual` sebesar `4,46:1` (di bawah WCAG AA `4,5:1`) [Prioritas disesuaikan: Rendah]
- **Rute:** `/login` dan `/register`
- **File sumber:** `src/components/auth/AuthVisual.tsx` (baris 27: `text-focus` di atas `bg-primary`)
- **Tampilan terdampak:** Semua tampilan (terukur oleh Lighthouse Accessibility pada Desktop dan Mobile untuk `/login` dan `/register`).
- **Maksud bug:** Lighthouse Accessibility menandai pelanggaran `color-contrast` pada teks eyebrow `12px` bold berwarna `#ffb703` (`text-focus`) di atas latar `#0e5a6b` (`bg-primary`) dengan rasio aktual **`4,46:1`** (kurang `0,04` dari ambang minimum WCAG AA `4,5:1`). Selain itu, pada `login-mobile.json` teramati 1 temuan sementara rasio `2,36:1` pada tautan `"Kembali ke beranda"` (`#455a64` di atas `#7899a1`) yang terkait animasi transisi `.auth-form-side` saat Lighthouse mengambil cuplikan render. Secara visual temuan ini minor dan **prioritasnya diturunkan menjadi Rendah**, namun tetap mudah diperbaiki.
- **Ekspektasi:** Cerahkan sedikit warna kuning teks eyebrow (atau pakai putih) agar rasio kontras melampaui `4,5:1` di atas `#0e5a6b` sehingga skor Lighthouse `/login` dan `/register` menjadi `100/100`.

### `S9`: Sidebar `/map` desktop (`1280x800`) memotong tombol `"Keluar (...)"` di tampilan awal
- **Rute:** `/map` (saat pengguna sudah login)
- **File sumber:** `src/components/map/AccessibilityMapExplorer.tsx` (baris 486, 629-635)
- **Tampilan terdampak:** Desktop `1280x800` (tinggi layar `<= 800px`).
- **Maksud bug:** Area daftar menu memiliki `overflow-y-auto` sehingga sebenarnya tetap dapat di-scroll, namun saat tautan ekstra pengguna login muncul (`Kontribusi saya`, `Moderasi admin` untuk admin, dan `Keluar ( Nama )`), tombol `Keluar (...)` terpotong di tampilan awal tepat di atas kartu `"Kontribusi publik"`.
- **Ekspektasi:** Padatkan spasi sidebar atau ringkaskan label `Keluar` agar seluruh menu akun langsung terlihat utuh tanpa perlu scroll pada tinggi `800px`.

### `S10`: Tombol `Keluar` mengarah ke halaman konfirmasi bawaan Auth.js berbahasa Inggris (mode gelap)
- **Rute:** `/api/auth/signout` (dipicu tombol `Keluar` di header dan sidebar `/map`)
- **File sumber:** `src/components/layout/SiteHeader.tsx` (baris 116-121, 210-217), `src/components/map/AccessibilityMapExplorer.tsx` (baris 630-635)
- **Tampilan terdampak:** Semua tampilan (Desktop, Zoom `200%`, Mobile).
- **Maksud bug:** Mengklik `Keluar` langsung menavigasi ke URL GET bawaan Auth.js `/api/auth/signout` yang menampilkan halaman konfirmasi generik berbahasa Inggris dengan tema gelap (`"Signout / Are you sure you want to sign out? / Sign out"`), sangat tidak selaras dengan antarmuka AksesKu yang berbahasa Indonesia dan bertema terang.
- **Ekspektasi:** Tampilkan pop-up/dialog konfirmasi berbahasa Indonesia mengikuti token tema terang AksesKu (mis. `"Apakah yakin ingin keluar?"` dengan tombol **`Ya, keluar`** dan **`Batal`**) yang memanggil aksi `signOut()` secara aman.

### `S11`: Struktur heading `/map` tidak berurutan (desktop `<h1>` ke `<h3>`, mobile `<h1>` `display: none`)
- **Rute:** `/map`
- **File sumber:** `src/components/map/MapPlaceCard.tsx` (baris 99: `<h3>`) dan `src/components/map/AccessibilityMapExplorer.tsx` (baris 670-678: `<h1>` di dalam `hidden lg:flex`)
- **Tampilan terdampak:** Semua tampilan (Desktop `1280x800`: skor Lighthouse Accessibility turun ke **`99/100`**; layar `< 1024px` Mobile & Zoom `200%`: `<h1>` tersembunyi `display: none`).
- **Maksud bug:** Elemen `<h1 class="font-display text-lg font-bold leading-tight text-ink">Fasilitas Publik</h1>` memang ada di DOM, tetapi dibungkus `<section class="hidden ... lg:flex">` sehingga di layar `< 1024px` tidak terlihat dan tidak dibaca pembaca layar. Di Desktop (`>= 1024px`), nama fasilitas pada kartu daftar langsung memakai `<h3>` tanpa `<h2>` di antaranya (`heading-order`).
- **Ekspektasi:** Ubah judul kartu di `MapPlaceCard.tsx` menjadi `<h2>` (tetap mempertahankan ukuran visual `text-[15px]`) dan sediakan `<h1>` semantik yang selalu hadir di semua ukuran layar (mis. `sr-only` pada layar `< 1024px`).

### `S12`: Navigasi bottom sheet `/map` salah label (`"Tutup"` malah membuka penuh) dan seluruh header memicu siklus 3 tahap
- **Rute:** `/map` (layar `< 1024px`)
- **File sumber:** `src/components/map/AccessibilityMapExplorer.tsx` (baris 464-468 dan 942-963)
- **Tampilan terdampak:** Zoom `200%` (`640x400`), Mobile `360x800`, dan Mobile sempit `320x568`.
- **Maksud bug:** Fungsi `cycleMobileSheet()` memutar status `collapsed -> half -> full -> collapsed` setiap kali area mana pun pada header bottom sheet diklik, termasuk label `"Lihat daftar"` dan `"Tutup"`. Akibatnya, saat panel berada di posisi `half` dan menampilkan teks **`"Tutup"`**, mengklik `"Tutup"` justru memperbesar panel menjadi **`full`** dan baru menutup pada klik berikutnya.
- **Ekspektasi:** Pisahkan aksi dengan jelas: tombol **`"Tutup"`** langsung menutup panel kembali ke `collapsed`, sedangkan kontrol ubah tinggi (mis. tombol **`"Perbesar"`/`"Perkecil"`** atau handle geser) khusus mengatur peralihan `half` dan `full`.

---

## 4. Temuan Risiko Rendah

### `R1`: Nama tempat OSM bertanda baca muncul paling atas
- **Rute:** `/map`
- **File sumber:** `src/server/places/list-places.ts` (pengurutan default `name ASC, id ASC`)
- **Tampilan terdampak:** Semua tampilan (berasal dari urutan API server).
- **Maksud bug:** Pengurutan alfabetis mentah menempatkan nama berawalan tanda baca (seperti `-111-212-325`, `-Bank Mini-221-322`, `.GBI Mulya Jaya`) di posisi paling atas daftar, sehingga kesan pertama saat membuka peta terlihat kurang rapi.
- **Ekspektasi:** Fasilitas yang sudah memiliki skor ditampilkan lebih dulu, atau nama berawalan huruf/angka normal (`A-Z`) diprioritaskan di atas nama berawalan tanda baca. *(Catatan koordinasi: `src/server/places/list-places.ts` adalah area backend.)*

### `R2`: Teks tombol, subjudul navbar, dan status sesi halaman Beranda tidak seragam
- **Rute:** halaman Beranda vs `/places/[id]` vs `/map`
- **File sumber:** `src/components/landing/CinematicLanding.tsx` (baris 152-159), `src/components/layout/SiteHeader.tsx`, `src/components/map/AccessibilityMapExplorer.tsx`
- **Tampilan terdampak:** Semua tampilan (paling tampak di desktop `1280x800` dan zoom `200%`).
- **Maksud bug:** Halaman Beranda memakai tombol **`Gabung`** tanpa subjudul logo dan tetap menampilkan **`Masuk`/`Gabung`** meskipun pengguna sedang login (tidak menerima state sesi `user`); `/places/[id]` memakai **`Daftar`** dan **`Masuk`** dengan subjudul **`Indonesia dapat diakses`**; sidebar desktop `/map` memakai **`Masuk / Daftar`** dengan subjudul **`Peta aksesibilitas`**.
- **Ekspektasi:** Istilah tombol akun (`Masuk` dan `Daftar`), subjudul brand, serta indikator pengguna login konsisten di seluruh halaman.

### `R3`: Kata kunci pencarian `q` di `/map` belum disinkronkan ke URL
- **Rute:** `/map`
- **File sumber:** `src/components/map/AccessibilityMapExplorer.tsx`
- **Tampilan terdampak:** Semua tampilan.
- **Maksud bug:** Setelah mencari `"masjid"` dan menampilkan `32.288` hasil, URL tetap `http://localhost:3000/map?profile=wheelchair` tanpa `q=masjid`. Jika halaman di-refresh atau tautannya dibagikan, hasil pencarian hilang.
- **Ekspektasi:** Parameter `q` ikut disinkronkan ke query string URL (mis. `/map?profile=wheelchair&q=masjid`) sama seperti `profile` dan `category`.

### `R4`: Spasi dropdown kategori dan wrapping label di layar sempit
- **Rute:** `/map` dan `/places/[id]/contribute`
- **File sumber:** `src/components/map/AccessibilityMapExplorer.tsx`, `src/components/ui/ChecklistItem.tsx` (baris 52)
- **Tampilan terdampak:** Mobile sempit `320x568`, Mobile `360x800`, dan Zoom `200%` (`640x400`).
- **Maksud bug:**
  - Di `/map` `320x568`, label aktif `"Kursi roda"` patah 2 baris (`47,25x32,5px`) dan `"Tunanetra"` (`60,8px`) meluber `1,55px` keluar tombol selebar `59,25px`. Di `360x800`, `"Kursi roda"` masih patah 2 baris. Dropdown `"Semua kategori"` menempel ke atas dengan sisa ruang `~15-16px` di bagian bawah.
  - Di `/places/[id]/contribute`, opsi **`"Tidak tahu"`** patah 2 baris pada `320x568`, `360x800`, dan `640x400` (`72px` vs `56px` untuk baris atas), serta di `320x568` teks `"Sebagian"` terlalu mepet lingkaran radio.
- **Ekspektasi:** Teks dropdown rata tengah secara vertikal, grup 4 profil memakai tata letak lega di layar sempit (mis. grid `2x2` atau scroll horizontal rapi), dan opsi checklist tidak patah baris canggung atau memakai lebar seragam.

### `R5`: Lingkaran hijau/pin dekoratif `AuthVisual` menabrak teks `"Fasilitas publik"`
- **Rute:** `/login` dan `/register`
- **File sumber:** `src/components/auth/AuthVisual.tsx` (baris 52-57)
- **Tampilan terdampak:** Semua tampilan (Desktop `1280x800`, Zoom `200%`, maupun Mobile `360x800`).
- **Maksud bug:** Elemen dekoratif lingkaran hijau (`auth-status`) dan pin kuning berada pada posisi yang tumpang tindih dengan teks `"Fasilitas publik"` di kartu ilustrasi panel promo.
- **Ekspektasi:** Posisi elemen dekoratif digeser agar tidak menutupi teks apa pun.

### `R6`: Bottom sheet terbuka menutupi atribusi Leaflet/OpenStreetMap
- **Rute:** `/map`
- **File sumber:** `src/components/map/AccessibilityMapExplorer.tsx`
- **Tampilan terdampak:** Mobile `360x800` dan Mobile sempit `320x568` saat bottom sheet dibuka.
- **Maksud bug:** Ketika daftar lokasi (bottom sheet) terbuka, panelnya menutupi pojok bawah peta tempat atribusi `Leaflet | OpenStreetMap contributors` berada (status DOM `occluded`).
- **Ekspektasi:** Saat bottom sheet terbuka sebagian, atribusi peta ikut naik di atas tepi panel; bila sheet penuh menutupi peta, atribusi tetap mudah diakses atau muncul kembali begitu panel ditutup.

### `R7`: Dua tombol hapus (`×`) muncul berdampingan pada input pencarian `/map`
- **Rute:** `/map`
- **File sumber:** `src/components/map/AccessibilityMapExplorer.tsx` (baris 514-531 `rail-search` dan baris 808-825 `mobile-search`)
- **Tampilan terdampak:** Semua tampilan pada browser berbasis Chromium (Desktop, Zoom `200%`, Mobile `360x800`, dan Mobile sempit `320x568`).
- **Maksud bug:** Karena kolom pencarian desktop maupun mobile memakai `type="search"` tanpa menyembunyikan tombol clear bawaan browser (`::-webkit-search-cancel-button`), saat ada teks pencarian muncul **dua ikon hapus (`×`) berdampingan**: tombol `×` biru bawaan browser di sebelah kiri dan tombol `×` kustom AksesKu di sebelah kanan.
- **Ekspektasi:** Hapus tombol clear bawaan browser (sembunyikan `::-webkit-search-cancel-button` atau gunakan `type="text"`) dan pertahankan hanya tombol hapus kustom AksesKu berukuran `44x44px`.

### `R8`: Kartu `"Pengajuan lokasi baru"` berstatus `Disetujui` di `/me/submissions` tidak memiliki tautan ke detail tempat
- **Rute:** `/me/submissions`
- **File sumber:** `src/app/me/submissions/page.tsx` (baris 149-170)
- **Tampilan terdampak:** Semua tampilan.
- **Maksud bug:** Pada bagian `"Penilaian checklist"`, nama tempat sudah berupa tautan `<Link href="/places/...">`. Namun pada bagian `"Pengajuan lokasi baru"`, nama tempat hanya dirender sebagai `<p>{place.name}</p>` meski statusnya sudah `Disetujui`, sehingga kontributor tidak bisa langsung klik menuju halaman fasilitas yang baru disetujui.
- **Ekspektasi:** Untuk pengajuan lokasi dengan status `Disetujui`, tampilkan tautan `<Link href="/places/${place.id}">` pada nama atau tombol `"Lihat lokasi"`.

### `R9`: Baris berstatus `Digantikan` di `/me/submissions` tetap menampilkan tombol `"Perbarui penilaian"`
- **Rute:** `/me/submissions`
- **File sumber:** `src/app/me/submissions/page.tsx` (baris 113-119)
- **Tampilan terdampak:** Semua tampilan.
- **Maksud bug:** Ketika kontributor mengirim revisi (`FR-09`), riwayat lama berstatus `Digantikan` dan riwayat baru berstatus `Menunggu moderasi` keduanya menampilkan tautan `"Perbarui penilaian"` yang identik, sehingga berpotensi membingungkan pengguna baris mana yang aktif.
- **Ekspektasi:** Tampilkan tombol `"Perbarui penilaian"` hanya pada baris kontribusi aktif (bukan yang sudah `Digantikan`), atau ubah label baris lama menjadi `"Lihat tempat"`.

### `R10`: Label aksesibel tombol `"Lokasi saya"` dan pin cluster tidak memuat teks yang tampak (WCAG 2.5.3)
- **Rute:** halaman Beranda (simulasi peta) dan `/map`
- **File sumber:** `src/components/map/LeafletMapCanvas.tsx` (baris 205, 421-444) dan `src/components/map/pin-html.ts` (baris 58-72)
- **Tampilan terdampak:** Tombol GPS pada lebar `>= 640px` (Desktop & Zoom `200%`); pin cluster pada semua tampilan (terdeteksi oleh audit Lighthouse `label-content-name-mismatch`, bobot `0`, penting untuk pengguna kontrol suara).
- **Maksud bug:**
  - Pada lebar `>= 640px`, tombol GPS menampilkan teks tampak **`"Lokasi saya"`** (`hidden sm:inline`), tetapi `aria-label`-nya berbunyi `"Tampilkan lokasi GPS saya saat ini"` (tidak memuat frasa literal `"Lokasi saya"`). Pada layar `< 640px`, teks tersembunyi dan lebar tombol hanya `43px` (`< 44px`).
  - Pin cluster di semua tampilan menampilkan SVG teks ringkas (mis. `94,5rb`), sementara `aria-label` memakai angka lengkap (`94.520 tempat di area ini...`).
- **Ekspektasi:** Selaraskan `aria-label` tombol GPS agar diawali teks yang tampak (mis. `"Lokasi saya: tampilkan lokasi GPS saat ini"`), lebarkan tombol GPS menjadi `>= 44px` di mobile, dan pastikan nama aksesibel cluster ramah kontrol suara.

### `R11`: Detail `/places/[id]` tidak langsung menyinkronkan `?profile=` saat muat awal dan nama panjang terpotong di `/map`
- **Rute:** `/places/[id]` dan `/map`
- **File sumber:** `src/components/places/PlaceDetailClient.tsx`, `src/components/map/MapPlaceCard.tsx` (baris 99)
- **Tampilan terdampak:** Desktop `1280x800` (nama kartu) dan semua tampilan (URL profil awal).
- **Maksud bug:** `/places/[id]` baru menambahkan `?profile=...` ke URL setelah pengguna mengklik tab profil (berbeda dengan `/map` yang langsung menyertakan `?profile=wheelchair`), dan pada kartu feed sidebar `/map` selebar `364px`, nama seperti `QA Uji E2E Puskesmas AksesKu` terpotong menjadi `QA Uji E2E Puskesma...`.
- **Ekspektasi:** Izinkan nama fasilitas di kartu sidebar `/map` wrap maksimal 2 baris (`line-clamp-2`) agar tidak cepat terpotong, dan pertimbangkan konsistensi query string `?profile=` di halaman detail.

---

## 5. Hasil Pengujian E2E Alur Tulis, Zoom `200%`, dan Lighthouse Accessibility

### 5.1 Hasil E2E Alur Tulis (`E2E-06` s.d. `E2E-13` dan `FR-09`)

Pengujian dijalankan langsung di browser Chromium (`1280x800`) pada `http://localhost:3000` dengan PostgreSQL lokal. Akun uji sementara (`qa.contributor.e2e@example.test` dan `qa.admin.e2e@example.test`) serta 2 pengajuan lokasi (`QA Uji E2E Puskesmas AksesKu` dan `QA Uji E2E Lokasi Ditolak`) sudah dihapus setelah pengujian selesai.

| ID | Alur yang diuji | Status | Bukti aktual di browser |
|---|---|---|---|
| `E2E-06` | Registrasi `/register` (negatif, positif, duplikat) | **Lulus** | Password `12345` ditolak (`"Kata sandi minimal 8 karakter."`); registrasi valid redirect ke `/login?registered=1` dengan toast `"Akun berhasil dibuat"`; email duplikat ditolak (`"Email ini sudah terdaftar. Silakan masuk."`). |
| `E2E-07` | Login & logout (`/login`, `/api/auth/signout`) | **Lulus (catatan `S10`)** | Password salah ditolak dengan pesan generik `"Email atau kata sandi tidak cocok. Periksa kembali lalu coba lagi."`; login valid redirect ke `/map?profile=wheelchair`. Tombol `Keluar` berfungsi, namun menuju halaman konfirmasi bawaan Auth.js berbahasa Inggris (dicatat sebagai `S10`). |
| `E2E-13` | RBAC kontributor ke `/admin` | **Lulus (catatan `S6`)** | Kontributor menerima `HTTP 403 Forbidden` sehingga tidak dapat melihat antrean moderasi, tetapi respons dari `src/proxy.ts` berupa teks polos tanpa tombol kembali (dicatat sebagai `S6`). |
| `E2E-08` | Pengajuan lokasi baru `/places/new` (negatif + 2 pengajuan) | **Lulus** | Submit kosong menampilkan field error (`"Nama tempat wajib diisi."`, `"Kategori wajib dipilih."`). Klik peta `LocationPickerMap` otomatis mengubah koordinat dari `(-6.327400, 108.325800)` ke `(-6.325493, 108.331954)`. Kedua lokasi tersimpan berstatus `Menunggu moderasi` di `/me/submissions` dan menghasilkan `0` hasil di pencarian `/map`. |
| `E2E-11a` | Moderasi lokasi admin `/admin` (duplikat `< 100 m`, batal tolak, tolak, setujui) | **Lulus** | `QA Uji E2E Lokasi Ditolak` (di dekat koordinat OSM) memicu `"Peringatan potensi lokasi duplikat (< 100 m)"` dengan daftar **`Masjid Dayah Suak Labu (0 meter)`** dan **`Pesantren Hubbul Wathan (48 meter)`**. Tombol `Tolak` -> `Batal` aman; `Ya, tolak lokasi` menurunkan antrean menjadi `1` dan menjaga total aktif `175.489`. `Setujui lokasi` pada `QA Uji E2E Puskesmas AksesKu` menaikkan total aktif menjadi `175.490` dan hanya lokasi ini yang muncul di `/map` dengan label `"Sumber data: Kontribusi lapangan"`. |
| `E2E-09` | Checklist 17 item `/places/[id]/contribute` (negatif + positif) | **Lulus** | Menjawab hanya `A1=Tidak tahu` ditolak (`"Minimal satu item checklist harus dijawab selain 'Tidak tahu'."`). Pengisian campuran 17 item (`A1=Ya`, `A2=Tidak`, `A3=Ya`, `A4=Ya`, `B1=Ya`, `B2=Sebagian`, `B3=Ya`, `C1=Ya`, `C2=Sebagian`, `C3=Ya`, `D1=Tidak`, `D2=Ya`, `D3=Ya`, `E1=Ya`, `E2=Ya`, `F1=Ya`, `F2=Tidak tahu`) menampilkan progres `17 dari 17 terisi (100%)` dan tersimpan berstatus `Menunggu moderasi`. Sebelum disetujui admin, halaman detail tetap `"Data belum tersedia"`. |
| `E2E-11b` & `E2E-12` | Moderasi checklist admin dan sinkronisasi skor 4 profil | **Lulus** | Admin melihat seluruh 17 jawaban dan catatan kontributor (`"Konsensus saat ini: belum ada data"`), lalu `Setujui & perbarui skor` menampilkan toast `"Penilaian disetujui. Skor diperbarui."`. Di `/places/[id]`: **`Kursi roda = 86` (`Sangat aksesibel`)**, **`Tunanetra = 73` (`Cukup aksesibel`)**, **`Tuli = 89` (`Sangat aksesibel`)**, **`Lansia = 86` (`Sangat aksesibel`)**, metadata `1 kontributor · 94% item terisi · diperbarui 22 Des 2026`, banner `"Data terbatas"`, dan daftar `"Yang perlu diperhatikan"` (`D1`, `A2`, `B2`, `C2`). Di `/map`, kartu dan `aria-label` marker menampilkan skor yang sama (`86` untuk Kursi roda, `73` untuk Tunanetra). |
| `E2E-10` (`FR-09`) | Revisi checklist mencabut skor lama seketika | **Lulus** | Revisi 3 item (`A1=Ya`, `A2=Ya`, `C1=Sebagian`, catatan `"Revisi FR-09 E2E"`) menampilkan pesan bahwa penilaian lama ditandai **`Digantikan`**. Di `/me/submissions`, riwayat baru `Menunggu moderasi` dan riwayat lama `Digantikan`. **Sebelum moderasi admin**, baik `/places/[id]` maupun `/map` langsung kembali ke **`Data belum tersedia`** (`0` kontributor, `0%` kelengkapan). Setelah admin menolak revisi, status tetap `Data belum tersedia`. |

*(Catatan jaringan: di log dev muncul beberapa `net::ERR_ABORTED` saat navigasi RSC/Server Action berpindah rute atau query pencarian berubah; tidak ada respons server `HTTP 500` maupun console error.)*

**Konfirmasi pembersihan database lokal:**  
`deletedPlaces=2`, `deletedUsers=2`, baseline akhir: `{"places":175489,"submissions":0,"answers":0,"scores":0,"users":1,"admins":1}`.

### 5.2 Hasil Uji Zoom `200%` (`640x400` dari `1280x800`) dan `prefers-reduced-motion`

| Rute | `innerWidth` | `scrollWidth` | Overflow | Header sticky | Total sticky/overlay | Ruang vertikal tersisa | Console error | Catatan utama |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| halaman Beranda | `640` | `640` | `0 px` | `0 px` | `0 px` | `400 px` | `0` | Hero `<h1>` memenuhi seluruh `400px` awal; navbar tetap menampilkan `Masuk`/`Gabung` saat login (`R2`); kartu simulasi menutupi kanan peta (`T4`). |
| `/map` | `640` | `640` | `0 px` | `73 px` | `343 px` | `~44-57 px` | `0` | Header (`73px`) + filter (`188px`) + bottom sheet (`82px`) + tombol mengambang (`44px`) menyisakan jalur peta sangat sempit dan sebagian tertutup (`S2`, `T3`). |
| `/places/[id]` (OSM) | `640` | `640` | `0 px` | `73 px` | `73 px` | `327 px` | `0` | Rapi, terbaca, tidak ada kontrol terpotong. |
| `/places/new` | `640` | `640` | `0 px` | `73 px` | `73 px` | `327 px` | `0` | Rapi, terbaca, form dan peta pemilih titik dapat diakses. |
| `/places/[id]/contribute` (scroll tengah) | `640` | `640` | `0 px` | `73 px` | `200 px` | `200 px` | `0` | Header (`73px`) + kartu progres sticky (`128px`) memakan `50%` layar (`S7`); teks opsi `"Tidak tahu"` wrap 2 baris (`R4`). |
| `/me/submissions` | `640` | `640` | `0 px` | `73 px` | `73 px` | `327 px` | `0` | Rapi, terbaca, tidak ada kontrol terpotong. |
| `/admin` | `640` | `640` | `0 px` | `73 px` | `73 px` | `327 px` | `0` | Rapi, KPI dan tab `Kontribusi`/`Lokasi` muat berdampingan. |
| `/login` (tamu) | `640` | `640` | `0 px` | `0 px` | `0 px` | `400 px` | `0` | Panel promo teal menumpuk di atas form sehingga form berada di luar layar awal (`S1`). |
| `/register` (tamu) | `640` | `640` | `0 px` | `0 px` | `0 px` | `400 px` | `0` | Panel promo teal menumpuk di atas form; `<h1>` mulai di `y=808` (`S1`). |

**Status uji `prefers-reduced-motion: reduce`:**  
Aturan media query aplikasi sudah terverifikasi ada di `src/app/globals.css` (baris 275-284 dan 434-454) serta helper `src/lib/scroll.ts`. Namun, alat browser otomatis yang dipakai pada sesi ini **tidak mendukung emulasi `page.emulateMedia()` maupun evaluasi `getComputedStyle()`**, sehingga pembuktian runtime pada preferensi OS `prefers-reduced-motion: reduce` masih perlu diverifikasi manual di browser pengguna.

### 5.3 Hasil Audit Lighthouse Accessibility (Desktop dan Mobile)

Pengujian dijalankan menggunakan `npx.cmd --yes lighthouse --only-categories=accessibility` dengan Google Chrome headless terhadap `http://localhost:3000`. Seluruh pelanggaran berasal dari elemen DOM aplikasi (bukan elemen dev overlay Next.js).

| Halaman | Preset Desktop | Preset Mobile | Audit gagal / peringatan yang ditemukan |
|---|---:|---:|---|
| halaman Beranda | **`100/100`** | **`100/100`** | Desktop: `label-content-name-mismatch` (bobot `0`) pada tombol GPS `"Lokasi saya"` (`R10`). Mobile: `0` temuan gagal. |
| `/map` | **`99/100`** | **`100/100`** | Desktop: `heading-order` (bobot `3`, `<h1>` langsung ke `<h3>` di `MapPlaceCard.tsx`, dicatat sebagai `S11`) dan `label-content-name-mismatch` (bobot `0`) pada pin cluster dan tombol GPS (`R10`). Mobile: `label-content-name-mismatch` (bobot `0`) pada 4 pin cluster (`R10`). |
| `/places/[id]` (OSM) | **`100/100`** | **`100/100`** | `0` temuan gagal pada Desktop maupun Mobile. |
| `/login` | **`96/100`** | **`96/100`** | Desktop & Mobile: `color-contrast` (bobot `7`) pada eyebrow `AuthVisual` `#ffb703` di atas `#0e5a6b` = **`4,46:1`** (`< 4,5:1`, dicatat sebagai `S8`). Mobile juga mencatat 1 temuan sementara `color-contrast` **`2,36:1`** pada tautan `"Kembali ke beranda"` terkait frame animasi `.auth-form-side`. |
| `/register` | **`96/100`** | **`96/100`** | Desktop & Mobile: `color-contrast` (bobot `7`) pada eyebrow `AuthVisual` `#ffb703` di atas `#0e5a6b` = **`4,46:1`** (`< 4,5:1`, dicatat sebagai `S8`). |

*(Catatan: `/places/new`, `/places/[id]/contribute`, `/me/submissions`, dan `/admin` memerlukan sesi login sehingga tidak termasuk dalam audit anonim CLI Lighthouse kali ini.)*

### 5.4 Hasil Cek Tambahan (`D1-D4`) dan Validasi Manual

Seluruh 27 item temuan (`T1-T4`, `S1-S2`, `S4-S12` dengan `S8` diprioritaskan Rendah, `R1-R11`) telah dikonfirmasi valid melalui validasi manual pengguna dan verifikasi ulang AI, sedangkan `S3` berstatus **Lulus (bukan bug)**.

| Kode | Cakupan uji | Status | Temuan dan bukti ringkas |
|---|---|---|---|
| `D1` | Mobile `360x800` dan `320x568` pada 4 rute login (`/places/new`, `/places/[id]/contribute`, `/me/submissions`, `/admin`) | **Lulus dasar, ada catatan minor** | `0 px` horizontal overflow dan `0` console error pada seluruh 4 rute. Catatan: (1) `/places/new` dropdown `"Kategori fasilitas"` setinggi `70px` dengan ikon panah turun ke baris baru dan tombol zoom Leaflet `30x30px` (`< 44px`); (2) `/places/[id]/contribute` gabungan header + progres sticky `270px` (`33,8%` di `360x800`, `47,5%` di `320x568`), `"Tidak tahu"` wrap 2 baris & `"Sebagian"` mepet radio di `320px`; (3) `/me/submissions` aman (`>= 44px`); (4) `/admin` rapi namun `"Lokasi aktif di peta"` belum memakai pemisah ribuan (`175490`); tautan footer `"Sistem desain (dev)"` setinggi `18,6px`. |
| `D2` | Verifikasi zoom peta desktop `/map` | **Terkonfirmasi `T1`** | Pada `1280x800` (`zoom 4` / `80%` dan `zoom 3` / `60%`, `east = 174,72`), request `200 OK`; mulai `zoom 2` (`40%`, `east = 231,33`) hingga `zoom 0` (`east = 572,34`), server membalas `HTTP 400` dan muncul `"Gagal memuat lokasi"`. Pada monitor desktop yang lebih lebar (`1440px`/`1920px`), `zoom 3` (`60%`) sudah melewati `180` derajat. |
| `D3` | Navigasi keyboard-only `1280x800` | **Sebagian lulus, ada celah legenda** | Skip link Beranda & `/map` **Lulus**; navigasi panah/`Home`/`End` profil rail `/map` **Lulus**; `Enter`/`Escape` pada `FloatingPlaceInspector` dan pemulihan fokus **Lulus**; `ArrowRight` dan cincin fokus ganda `.checklist-option` A1 **Lulus**. **Celah:** di desktop `1280x800`, `MapLegend` selalu terbuka tanpa tombol toggle/tutup (`lg:hidden`) sehingga pengguna keyboard tidak bisa menutupnya (`Escape`/`Enter` baru aktif di `< 1024px`). |
| `D4` | Audit kode `prefers-reduced-motion: reduce` | **Sebagian aman, 1 celah** | `src/app/globals.css` (baris 275-284, 434-454) dan `src/lib/scroll.ts` sudah menghormati `prefers-reduced-motion`. **Celah kode:** klik cluster di `src/components/map/LeafletMapCanvas.tsx` (baris 209) memanggil `map.setView(...)` tanpa `{ animate: !prefersReducedMotion() }`. *(Pengujian runtime pada setelan OS tetap disarankan sebelum rilis.)* |

---

## 6. Daftar Celah Pekerjaan yang Belum Selesai

### A. Status Sisa H7 (QA, Aksesibilitas, Data, dan Keamanan)
1. ~~Uji E2E alur autentikasi dan mutasi di browser~~ **Selesai (22 Des 2026)** pada lingkungan lokal (`E2E-06` s.d. `E2E-13` dan `FR-09`, lihat bagian 5.1).
2. **Uji aksesibilitas lanjutan:**
   - ~~Zoom browser `200%`~~ **Selesai (22 Des 2026)** pada 9 rute (lihat bagian 5.2).
   - ~~Audit otomatis Lighthouse Accessibility~~ **Selesai (22 Des 2026)** untuk 5 rute publik Desktop dan Mobile (lihat bagian 5.3).
   - ~~Cek mobile `360px`/`320px` 4 rute login (`D1`), zoom peta desktop (`D2`), keyboard-only (`D3`), dan audit kode `prefers-reduced-motion` (`D4`)~~ **Selesai (22 Des 2026)** (lihat bagian 5.4).
   - **Belum selesai:** pengujian pembaca layar (NVDA / VoiceOver), verifikasi runtime `prefers-reduced-motion: reduce` pada setelan OS/DevTools, dan audit Lighthouse/axe pada 4 rute yang memerlukan login (`/places/new`, `/places/[id]/contribute`, `/me/submissions`, `/admin`).
3. **Verifikasi visual data OSM dan keputusan `docs/seed-locations.csv`:** file `docs/seed-locations.csv` saat ini masih kosong (header-only); tim perlu memutuskan apakah data demo/awal cukup memakai arsip OSM 38 provinsi atau tetap menambah 15-20 lokasi survei lapangan terverifikasi.
4. **Audit dependensi dan risiko residual keamanan (`docs/SECURITY_AUDIT.md`):** jalankan `npm audit` serta rencanakan mitigasi sebelum trafik publik besar (rate limit login dan API publik via WAF/Redis, CSP report-only, dan kebijakan lockout akun).

### B. Sisa H8 (Deploy dan Lingkungan Produksi)
5. **Deploy ke Vercel dan penyiapan PostgreSQL produksi terkelola** (saat ini belum ada URL live maupun database produksi).
6. **Migrasi, seed, dan impor data produksi:** jalankan `npx prisma migrate deploy` (pastikan role migrasi diizinkan menjalankan `CREATE EXTENSION pg_trgm`), `npm run db:seed`, serta impor data lokasi yang disepakati tim.
7. **Smoke test produksi (`E2E-16`) dan pembaruan URL live di `README.md`:** verifikasi header keamanan produksi (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS, tanpa `X-Powered-By`).

### C. Koordinasi Tim (Fitur `voice` dan `issuereport`)
8. Sesuai koordinasi tim 22 Desember 2026, fitur di branch lama 18 Desember (`feat/fe-voice-guide` untuk Mode Suara/TTS dan `chore/int-release-prep` untuk laporan fasilitas rusak `IssueReport`) belum masuk ke `main` (commit `5b55acf`, PR #7). Pengujian UI/UX pada kedua fitur tersebut menunggu hingga tim selesai melakukan merge ke `main`.

### D. Pekerjaan Perbaikan UI/UX Berikutnya dan Inti H9-H10
- **Prioritas perbaikan UI/UX (aman tanpa menyentuh area `voice`/`issuereport`):**
  - Halaman Beranda, `/map`, `/login`, `/register`: `T1`, `T2`, `T3` (termasuk toggle/tutup desktop `D3`), `T4`, `S1`, `S2`, `S4`, `S5`, `S8` (Rendah), `S9`, `S11`, `S12`, `R3`, `R4`, `R5`, `R6`, `R7`, `R10`, `R11`, dan `D4` (`ClusterMarker`).
  - Form pengajuan, kontribusi, & riwayat: `S7`, `R8`, `R9`, dan polesan dropdown/zoom di `/places/new` (`D1`).
  - Membutuhkan koordinasi tim BE/layout: `S6` (`src/proxy.ts`), `S10` (dialog konfirmasi keluar bertema AksesKu), `R1` (`list-places.ts`), dan `R2` (penyeragaman `SiteHeader` dan navbar Beranda).
- **H9-H10:**
  - Finalisasi `docs/SCORING.md`, `docs/QNA_JURI.md`, `docs/E2E_CHECKLIST.md`, `docs/A11Y_CHECKLIST.md`, dan `README.md` setelah fitur tim masuk `main` dan deploy produksi siap.
  - Pengambilan screenshot final aplikasi, video demo cadangan, audit repo akhir (`typecheck`, `lint`, `test`, `build`), code freeze, dan latihan presentasi 10 menit beserta simulasi tanya-jawab juri.
