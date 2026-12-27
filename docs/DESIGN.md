# DESIGN — AksesKu

Dokumen desain untuk `docs/DESIGN.md`. Dibaca oleh semua prompt FE. Kalau ada yang diubah, ubah di sini dulu, baru di kode.

Subjek: peta aksesibilitas fasilitas publik.
Audiens: pengguna kursi roda, tunanetra, tuli/kurang dengar, lansia dan pendamping; kontributor; admin.
Tugas utama layar: melihat skor yang bisa dipercaya untuk satu profil, lalu memahami alasannya.

---

## 1. Prinsip

1. **Peta adalah rumah.** Halaman utama adalah peta. Detail dan filter muncul sebagai panel di atasnya, bukan halaman terpisah, kecuali rincian lengkap (`/places/[id]`).
2. **Satu hal yang diingat: pemilih profil.** Memilih profil mengubah seluruh tampilan (pin, skor, label, urutan hasil). Dekorasi lain ditahan.
3. **Skor selalu bisa ditelusuri.** Setiap skor tampil bersama jumlah kontributor, persentase item terisi, dan tanggal pembaruan. Tidak ada skor tanpa konteks data.
4. **Warna tidak pernah sendirian.** Setiap status memakai warna + bentuk ikon + teks.
5. **Jujur soal batas data.** "Data terbatas" dan "Data belum tersedia" adalah keadaan yang dirancang, bukan pesan error.
6. **Bukan sertifikasi.** Keterangan "Skor ini berasal dari penilaian kontributor, bukan sertifikasi resmi" ada di halaman detail.

## 2. Token

### 2.1 Warna dasar

| Nama | Hex | Peran | Kontras (diverifikasi) |
|---|---|---|---|
| `--ink` | `#10222B` | Teks utama, ikon, cincin fokus | 15,3:1 di atas `--canvas` |
| `--ink-muted` | `#455A64` | Teks sekunder, keterangan | 6,8:1 di atas `--canvas` |
| `--canvas` | `#F5F8F9` | Latar halaman | - |
| `--surface` | `#FFFFFF` | Panel, form, popup | - |
| `--primary` | `#0E5A6B` | Tombol utama, tautan, tab aktif | 7,8:1 dengan teks putih |
| `--focus` | `#FFB703` | Lingkar luar fokus (dipasangkan dengan `--ink`) | lihat 2.3 |
| `--line` | `#C9D6DB` | Garis pemisah dekoratif | tidak untuk batas kontrol |
| `--line-strong` | `#7B909A` | Batas input, checkbox, radio | 3,1:1 di atas `--canvas` |
| `--map-user` | `#1D4ED8` | Penanda lokasi GPS pengguna di peta; tint `#EFF6FF` untuk tombol aktif | 6,7:1 di atas `--surface` |

### 2.2 Warna label skor

Warna dipakai dengan dua cara: **solid** (teks putih di atas warna) dan **tint** (teks `--ink` di atas warna muda). Semua pasangan sudah dihitung.

| Label | Rentang | Warna solid | Teks putih | Tint | Teks `--ink` di tint | Ikon (bentuk) |
|---|---|---|---|---|---|---|
| Sangat aksesibel | 80-100 | `#0B7A62` | 5,3:1 | `#E3F3EE` | 14,3:1 | Lingkaran + centang |
| Cukup aksesibel | 60-79 | `#6E6200` | 6,2:1 | `#F6F0C8` | 14,2:1 | Segitiga + tanda seru |
| Aksesibilitas terbatas | 40-59 | `#B33A08` | 6,0:1 | `#FCE6DA` | 13,6:1 | Belah ketupat + garis |
| Sulit diakses | 0-39 | `#7C2D6B` | 8,6:1 | `#F3E1EF` | 13,1:1 | Persegi + silang |
| Data belum tersedia | - | `#455A64` (abu) | 7,2:1 | `#E8EEF0` | - | Lingkaran putus-putus + tanda tanya |

Catatan: warna solid dipilih bervariasi dalam terang dan hue (hijau-teal, zaitun, oranye, plum) supaya tetap bisa dibedakan pada buta warna merah-hijau; bentuk dan teks tetap penanda utama. Kontras teks kecil di atas tint dengan warna solid sebagai teks hanya 4,6-6,9:1, jadi untuk teks di atas tint selalu pakai `--ink`, bukan warna solid.

"Data terbatas" (kelengkapan < 40% atau kontributor < 2) tidak punya warna sendiri: tampil sebagai lencana tambahan bergaris putus dengan ikon jam pasir di samping label skor, bukan menggantikannya.

### 2.3 Fokus keyboard

Cincin ganda agar terlihat di latar terang maupun gelap:

```css
:focus-visible {
  outline: 3px solid var(--ink);
  outline-offset: 2px;
  box-shadow: 0 0 0 6px var(--focus);
}
```

Kuning saja hanya 1,6:1 di atas `--canvas`, jadi garis `--ink` yang menanggung kontras (15,3:1); kuning menjadi penanda tambahan. Jangan pernah `outline: none` tanpa pengganti.

### 2.4 Huruf

| Peran | Huruf | Bobot | Catatan |
|---|---|---|---|
| Teks dan antarmuka | Atkinson Hyperlegible | 400, 700 | Dirancang untuk keterbacaan low vision. Muat lewat `next/font/google`, self-host. |
| Judul dan angka skor | Bricolage Grotesque | 600, 700 | Jelas berbeda karakternya dari huruf teks. Dipakai hanya untuk judul halaman, judul panel, dan angka skor besar. |

Fallback: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`.

Skala tipografi (basis 16px, rasio sekitar 1,2):

| Token | Ukuran / tinggi baris | Pemakaian |
|---|---|---|
| `text-xs` | 13px / 18px | Keterangan data (kontributor, tanggal). Tidak lebih kecil dari ini. |
| `text-sm` | 14px / 20px | Label tambahan, bantuan form |
| `text-base` | 16px / 24px | Teks isi, tombol, input (16px mencegah zoom otomatis di iOS) |
| `text-lg` | 19px / 28px | Judul item, nama tempat di daftar |
| `text-xl` | 23px / 30px | Judul panel |
| `text-2xl` | 28px / 34px | Judul halaman |
| `text-score` | 40px / 44px (Bricolage, 700) | Angka skor di panel dan detail |

Panjang baris teks isi maksimal 70 karakter (`max-w-prose`). Rata kiri untuk semua teks; tidak ada teks rata tengah kecuali angka skor di dalam lingkaran.

### 2.5 Jarak, bentuk, bayangan

- **Jarak:** kelipatan 4px (`4, 8, 12, 16, 24, 32, 48`). Jarak antar-kelompok form 24px, antar-item dalam kelompok 12px.
- **Radius bertingkat (Civic Material You):** `10px` kontrol (input, tombol), `16px` panel dan kartu hasil, `24px` sudut atas bottom sheet dan dialog, `9999px` untuk pill status, tab navigasi aktif, dan chip pemilih profil.
- **Bayangan:** tiga tingkat lembut. `shadow-card` (kartu utama di atas `--canvas`: `0 1px 2px rgba(16,34,43,.04), 0 4px 12px rgba(16,34,43,.05)`), `shadow-float` (panel dan popup yang melayang di atas peta: `0 4px 14px rgba(16,34,43,.08), 0 12px 32px rgba(16,34,43,.14)`), dan `shadow-sheet` (bottom sheet: `0 -8px 24px rgba(16,34,43,.12)`).
- **Frosted glass terkendali:** efek kaca buram (`rgba(255,255,255,0.91)` + `backdrop-filter: blur(14px)`) hanya digunakan pada panel yang **melayang di atas peta** (inspector, legenda, bar pencarian mobile, popover `Lainnya`). Formulir panjang dan tabel tetap solid 100% agar keterbacaan maksimal.
- **Tinggi header:** `--header-height-mobile: 56px` untuk layar < 1024px dan `--header-height-desktop: 72px` untuk layar >= 1024px. Header lengket, header pendarat, dan perhitungan tinggi peta memakai token ini.
- **Target sentuh:** minimal 44x44px, termasuk ikon penutup panel dan marker.

### 2.6 Gerak

- Hanya respons terhadap aksi: panel terbuka/tertutup (200ms, ease-out), status tersimpan, marker terpilih.
- Tidak ada animasi masuk saat halaman dimuat, tidak ada hover bergerak di setiap kartu.
- `@media (prefers-reduced-motion: reduce)`: semua transisi menjadi 0ms, panel langsung muncul.

## 3. Layout dan wireframe

Konvensi ASCII: `[ ]` tombol, `( )` radio, `▸` item yang bisa dibuka, `●◆▲■` marker sesuai bentuk label.

### 3.1 Peta (ponsel 360px)

```text
┌──────────────────────────────┐
│ AksesKu              [Masuk] │  header 56px
├──────────────────────────────┤
│ 🔍 Cari nama tempat          │  kolom cari
│ ┌────┬────┬────┬────┐        │  pemilih profil: 4 tombol berikon + teks,
│ │Kursi│Tuna│Tuli│Lan-│        │  tinggi 56px, yang aktif berlatar --primary
│ │roda │netra│    │sia │        │
│ └────┴────┴────┴────┘        │
│                              │
│        ●        ◆            │
│   ▲         ■                │  PETA (Leaflet), marker berbentuk
│        ●                     │  sesuai label skor
│                              │
├──────────────────────────────┤  ← pegangan geser (bottom sheet)
│ ━━                           │
│ 12 tempat untuk kursi roda   │  daftar hasil (alternatif teks peta)
│ ● Tempat Contoh 1    82 Sangat│
│ ▲ Tempat Contoh 2    64 Cukup │
└──────────────────────────────┘
```

Bottom sheet punya tiga posisi: tertutup (hanya judul + jumlah, 72px), setengah, penuh. Memilih marker atau item daftar membuka detail ringkas di sheet setengah. Saat halaman pertama dimuat **tidak ada lokasi yang dipilih otomatis**; detail hanya terbuka dari aksi eksplisit pengguna. Mobile memiliki filter kategori + reset, state memuat/kosong/error dengan tombol "Coba lagi", legenda yang dapat dibuka/ditutup, serta kontrol zoom peta yang tetap terlihat di atas sheet.

### 3.2 Peta (desktop 1280px)

```text
┌──────────────────────────────────────────────────────────────┐
│ AksesKu     Peta  Tambah lokasi  Kontribusi saya   [Masuk]   │
├─────────────────────┬────────────────────────────────────────┤
│ 🔍 Cari nama tempat │                                        │
│ Profil              │              ●          ◆              │
│ [Kursi roda][Tuna.. │        ▲                               │
│ [Tuli][Lansia]      │                    ■                   │
│ Kategori ▾          │      ●                                 │
│─────────────────────│                                        │
│ 12 tempat           │            PETA                        │
│ ● Tempat Contoh 1   │                                        │
│   82 Sangat aks.    │                                        │
│ ▲ Tempat Contoh 2   │                                        │
│   64 Cukup aks.     │                                        │
└─────────────────────┴────────────────────────────────────────┘
 panel kiri 400px, bisa discroll; detail ringkas menggantikan daftar
 di panel yang sama dengan tombol "← Kembali ke daftar".
```

Filter profil dan kategori tersinkron ke URL (`?profile=&category=`) memakai `window.history.replaceState` tanpa memuat ulang/scroll; nilai query awal divalidasi di server (nilai tidak valid kembali ke default).

### 3.3 Detail fasilitas `/places/[id]`

Ponsel (kolom tunggal); desktop: kolom kiri ringkasan (320px, sticky), kolom kanan rincian.

```text
┌──────────────────────────────┐
│ ← Peta                       │
│ Tempat Contoh 1              │  text-2xl, Bricolage
│ Rumah sakit · Jl. Contoh 1   │
│                              │
│ Profil: [Kursi roda ▾]       │  pemilih profil yang sama dengan peta
│ ┌──────────────────────────┐ │
│ │ ◯ 82   Sangat aksesibel  │ │  angka skor + ikon bentuk + label
│ │ 4 kontributor · 88% item │ │
│ │ terisi · diperbarui 12 Des│ │
│ └──────────────────────────┘ │
│ Skor semua profil            │
│ Kursi roda 82 · Tunanetra 61 │
│ Tuli 70 · Lansia 78          │
│                              │
│ Skor per kategori            │
│ A Akses masuk    ████████░ 88│
│ B Pergerakan     ██████░░░ 65│
│ C Toilet         █████████ 95│
│ D Navigasi       ███░░░░░░ 30│
│ E Parkir         ██████░░░ 60│
│ F Layanan        ███████░░ 75│
│                              │
│ Yang perlu diperhatikan      │
│ ■ D1 Guiding block menerus   │  item NO/PARTIAL, dengan teks jawaban
│   Tidak ada                  │
│ ▲ B2 Tombol lift taktil      │
│   Sebagian                   │
│                              │
│ Skor ini dari penilaian      │
│ kontributor, bukan sertifikasi│
│ resmi.                       │
│ [ Tambah penilaian ]         │
└──────────────────────────────┘
```

Batang kategori: panjang batang + angka + label teks kategori; warna batang mengikuti label skor kategori tersebut dan angka selalu tertulis.

### 3.4 Form checklist `/places/[id]/contribute`

```text
┌──────────────────────────────┐
│ Nilai Tempat Contoh 1        │
│ 9 dari 17 terisi  ▓▓▓▓▓░░░░  │  progres, sticky di atas
│                              │
│ A. Akses masuk               │  <fieldset> per kategori, <legend> = judul
│ ┌──────────────────────────┐ │
│ │ A1 Jalur tanpa tangga    │ │  tiap item = <fieldset>, legend = label
│ │ atau ramp landai         │ │
│ │ Ramp tidak lebih curam   │ │  help_text (text-sm, --ink-muted)
│ │ dari yang bisa dilewati. │ │
│ │ (•) Ya   ( ) Sebagian    │ │  4 radio besar (kartu 56px),
│ │ ( ) Tidak ( ) Tidak tahu │ │  bisa dipilih dengan sentuh dan panah
│ └──────────────────────────┘ │
│ ...                          │
│ Catatan (opsional)           │
│ [____________________]       │
│ [ Kirim penilaian ]          │
└──────────────────────────────┘
```

Radio: pilihan terpilih punya batas 2px `--primary`, latar tint, dan ikon centang di dalam kartu (bukan warna saja). "Tidak tahu" selalu ada dan setara; mengosongkan lebih baik daripada menebak.

### 3.5 Antrean moderasi `/admin`

```text
Ponsel                          Desktop
┌───────────────────────┐       ┌───────────────┬───────────────────────┐
│ Antrean moderasi      │       │ [Kontribusi 5]│ Tempat Contoh 1       │
│ [Kontribusi 5][Lokasi 2]      │ [Lokasi 2]    │ oleh Budi · 3 jam lalu│
│ ┌───────────────────┐ │       │───────────────│                       │
│ │ Tempat Contoh 1   │ │       │▸ Contoh 1  3j │ Jawaban vs skor saat ini
│ │ Budi · 3 jam lalu │ │       │▸ Contoh 2  5j │ A1 Ya       (saat ini 0,9)
│ │ 14 jawaban        │ │       │▸ Contoh 3  1h │ D1 Tidak    (saat ini 0,4)
│ │ [Periksa]         │ │       │               │ ...                   │
│ └───────────────────┘ │       │               │ [Tolak]   [Setujui]   │
└───────────────────────┘       └───────────────┴───────────────────────┘
```

Menolak meminta konfirmasi singkat. Hasil aksi diumumkan lewat `aria-live="polite"`.

## 4. Komponen dan keadaan

Setiap komponen wajib punya keadaan: default, hover, fokus, aktif, nonaktif, memuat, error, kosong (bila relevan).

| Komponen | Deskripsi | Catatan keadaan |
|---|---|---|
| `ProfileSwitcher` | 4 tombol segmented, ikon + teks, `role="radiogroup"`/`role="radio"`. Aktif: latar `--primary`, teks putih, centang kecil. | Roving `tabIndex`; panah kiri/kanan/atas/bawah serta Home/End memindahkan pilihan; disabled saat memuat; fokus tetap pada tombol; mengumumkan "Menampilkan skor untuk ...". |
| `ScoreBadge` | Ikon bentuk + angka + label teks. Varian `solid` (di peta/panel) dan `tint` (di daftar). Varian `unavailable` untuk "Data belum tersedia". | Tidak pernah hanya warna. |
| `DataQualityNote` | Baris keterangan: "4 kontributor · 88% item terisi · diperbarui 12 Des". Bila terbatas, tampil lencana "Data terbatas" bergaris putus + penjelasan satu kalimat. | Selalu ada di dekat skor. |
| `MapMarker` | Divicon SVG 40px (area sentuh 44px): bentuk per label, warna solid, tepi putih 2px agar terbaca di atas tile OSM. | Terpilih: cincin `--ink` 3px + ukuran 48px. Fokus: cincin fokus ganda. Setiap marker adalah `role="button"` dengan `aria-label` nama + skor/label, `aria-pressed`, ID stabil, dan dapat diaktifkan dengan keyboard. |
| `PlaceListItem` | Baris: ikon bentuk, nama, kategori, skor + label. Dipisah garis `--line`, tanpa bayangan. | Aktif/terpilih: latar tint `--primary` 8%, bar kiri 4px `--primary`. |
| `BottomSheet` / `SidePanel` | Sheet ponsel (3 posisi) dan panel samping desktop. Esc menutup; fokus kembali ke marker/daftar pemicu. | `role="dialog"` hanya bila modal; di peta pakai `region` dengan label. |
| `CategoryBar` | Satu baris: kode+nama kategori, batang, angka. | Batang tidak berarti tanpa angka. |
| `ChecklistItem` | fieldset + legend, help text, 4 radio kartu. | Error: batas `#B33A08`, ikon ⚠ dan teks "Pilih salah satu jawaban" di bawah item. |
| `StatusPill` | Status kontribusi/lokasi: Menunggu moderasi (jam pasir), Disetujui (centang), Ditolak (silang), Digantikan (panah lingkar). Teks selalu tampil. | |
| `Toast` / `Alert` | `role="status"` untuk sukses, `role="alert"` untuk error. Tidak hilang otomatis kurang dari 8 detik; ada tombol tutup. | |
| `EmptyState` | Ikon sederhana + kalimat arah + satu tombol. | Lihat microcopy. |
| `Button` | `primary` (latar `--primary`), `secondary` (batas `--primary`, latar putih), `danger-outline` (batas `#B33A08`). Tinggi 48px, 44px minimum. | Memuat: label berganti "Mengirim..." dan tombol nonaktif; tidak sekadar spinner. |
| `TextField`, `Select`, `Textarea` | Label di atas, bantuan di bawah, error di bawah bantuan dengan ikon. Batas `--line-strong`. | Teks 16px. |

## 5. Microcopy (bahasa Indonesia)

Aturan: kalimat huruf kecil biasa, kata kerja jelas, satu nama per aksi di seluruh alur ("Kirim penilaian" menghasilkan "Penilaian terkirim"), tidak ada istilah teknis.

| Konteks | Teks |
|---|---|
| Kolom cari | Placeholder: "Cari nama tempat" |
| Pemilih profil | Label grup: "Tampilkan skor untuk" ; tombol: "Kursi roda", "Tunanetra", "Tuli", "Lansia" |
| Hasil | "12 tempat untuk kursi roda" |
| Simulasi landing | "Simulasi visual: peta dan kartu di bawah memakai data contoh fiktif untuk memperlihatkan cara skor bekerja." + label "Data contoh (simulasi)"; CTA mengarah ke `/map?profile=&category=` untuk fasilitas nyata. |
| Data terbatas | "Data terbatas: baru 1 kontributor dan 30% item terisi. Skor bisa berubah setelah ada penilaian lain." |
| Data belum tersedia | "Belum ada penilaian untuk tempat ini. Jadilah yang pertama menilai." |
| Keterangan skor | "Skor ini dari penilaian kontributor dan sudah dimoderasi. Ini bukan sertifikasi resmi." |
| Tidak ada hasil | "Tidak ada tempat untuk pencarian ini. Coba ganti profil atau hapus kata kunci." |
| Peta gagal dimuat | "Peta tidak bisa dimuat. Periksa koneksi, lalu coba lagi." + tombol "Coba lagi". Daftar teks tetap tampil. |
| Form belum lengkap | Di atas form: "Ada 2 item yang belum dijawab." Di item: "Pilih salah satu jawaban, atau 'Tidak tahu'." |
| Sukses kirim | "Penilaian terkirim. Admin akan memeriksanya sebelum memengaruhi skor." + tautan "Lihat status penilaian saya" |
| Perlu login | "Masuk untuk menilai tempat ini." + tombol "Masuk" dan "Daftar" |
| Akses admin ditolak | "Halaman ini hanya untuk admin." + tautan "Kembali ke peta" |
| Antrean kosong | "Tidak ada yang menunggu moderasi." |
| Setujui / Tolak | Tombol "Setujui" dan "Tolak"; konfirmasi: "Tolak penilaian ini? Penilaian tidak akan dihitung dalam skor." ; hasil: "Penilaian disetujui. Skor diperbarui." / "Penilaian ditolak." |
| Rate limit | "Terlalu banyak pengiriman. Coba lagi dalam 10 menit." |

## 6. Aturan aksesibilitas yang harus lolos

- Kontras teks minimal 4,5:1 (teks besar 3:1); batas kontrol dan ikon bermakna minimal 3:1.
- Tidak ada informasi hanya lewat warna: status, skor, marker, batang kategori, pilihan radio.
- Semua fungsi dapat dipakai dengan keyboard; urutan tab mengikuti urutan visual; tautan "Lewati ke konten" ada di awal.
- Fokus selalu terlihat (bagian 2.3).
- Target sentuh minimal 44x44px.
- Setiap input punya `<label>`; grup radio memakai `fieldset` + `legend`; error dikaitkan dengan `aria-describedby`.
- Perubahan dinamis (hasil pencarian, status aksi) diumumkan lewat `aria-live`.
- Peta punya alternatif teks lengkap (daftar hasil) dengan fungsi setara.
- Zoom 200% dan lebar 320px tanpa kehilangan konten atau scroll horizontal (kecuali peta).
- `prefers-reduced-motion` dihormati.
- Atribusi OpenStreetMap tetap terlihat di peta.

## 7. Peta

- Tile OpenStreetMap standar; boleh diredam dengan `filter: saturate(.6) contrast(.95)` pada tile pane agar marker menonjol, selama nama jalan tetap terbaca (periksa visual).
- Klaster: lingkaran `--ink` dengan angka putih; saat dibuka, marker anak muncul tanpa animasi yang menutupi interaksi.
- Marker diambil dari `GET /api/places` per `bbox`; jangan menggambar ulang seluruh marker saat hanya panel yang berubah.
- Kontrol zoom peta, legenda (`aria-controls` + Escape), inspector/panel detail, dan bottom sheet dapat ditutup dengan Escape; fokus dikembalikan ke pemicu yang masih terlihat (kartu daftar, marker, toggle sheet, atau kontainer peta).
- Saat `GET /api/places` gagal, kosongkan data basi (jangan menampilkan marker lama) dan tampilkan error + tombol "Coba lagi" di desktop maupun mobile.

## 8. Tinjauan terhadap pola generik (sudah dilakukan)

| Kecenderungan generik | Keputusan di sini |
|---|---|
| Latar krem + serif + aksen terakota | Dihindari: latar abu-biru dingin, aksen teal tua, huruf sans yang dipilih karena keterbacaan. |
| Latar hampir hitam + satu aksen neon | Tidak dipakai; mode terang saja untuk MVP. |
| Kartu seragam dengan satu radius dan bayangan lembut yang sama | Radius bertingkat; daftar dipisah garis tanpa bayangan; bayangan hanya untuk elemen melayang. |
| Label huruf kapital di atas setiap judul, titik tengah, "→" di tombol | Tidak dipakai. |
| Satu kata di judul diberi warna/miring | Tidak dipakai. |
| Penomoran 01/02/03 | Hanya kode kriteria A1-F2, yang memang data. |
| Animasi masuk di tiap bagian | Gerak hanya sebagai respons aksi. |
| Gradien dekoratif | Tidak ada; warna hanya membawa arti (label skor). |

Perubahan dari usulan awal di PROMPTS.md: warna "Cukup aksesibel" diganti dari `#8A7A00` menjadi `#6E6200` karena yang lama hanya 4,3:1 dengan teks putih (di bawah AA). Warna "Aksesibilitas terbatas" diganti dari `#C2410C` menjadi `#B33A08` agar teks putih nyaman terbaca (6,0:1).

## 9. Checklist penerimaan UI

- [ ] Semua pasangan warna di bagian 2 dipakai persis seperti tabel; tidak ada hex lain di komponen.
- [ ] Pemilih profil mengubah pin, skor, dan label di peta dan detail.
- [ ] Setiap skor tampil dengan `DataQualityNote`.
- [ ] 360px, 768px, 1280px diperiksa untuk peta, detail, form, admin.
- [ ] Alur keyboard penuh: peta → pilih profil → pilih tempat → detail → form → kirim.
- [ ] Zoom 200% dan reduced motion diuji.
- [ ] Semua keadaan kosong/error/memuat punya teks dari bagian 5.

---

## 10. Identitas Visual & Filosofi Logo

Logo resmi **AksesKu** dirancang agar terbaca tegas hingga ukuran favicon `16×16px`, selaras dengan karakter *civic cartography* aplikasi, dan menghindari ikon klise.

### 10.1 Filosofi Bentuk

| Elemen | Makna |
|---|---|
| **Ubin persegi membulat (`rx=16` pada grid `64×64`)** | Menyerupai tombol/kartu antarmuka AksesKu (`--radius-card`) sehingga terasa ramah, kokoh, dan mudah dikenali sebagai ikon aplikasi web maupun perangkat mobile. |
| **Siluet pin lokasi putih** | Mewakili fungsi utama AksesKu sebagai **peta fasilitas publik** nyata di Indonesia (sesuai prinsip 1: *Peta adalah rumah*). |
| **Jalur tanjak terbuka membentuk huruf "A"** | Garis diagonal naik menuju puncak kanan melambangkan **akses tanpa hambatan (ramp/jalan landai)** yang juga membentuk huruf awal **A** dari *AksesKu*. |
| **Titik suar kuning (`#FFB703`) di puncak** | Satu aksen terarah (*one deliberate accent*) yang melambangkan **tujuan yang jelas, terverifikasi, dan mudah ditemukan**. |

### 10.2 Makna Warna

| Warna | Hex | Peran & Kontras |
|---|---|---|
| **Teal Publik (`--primary`)** | `#0E5A6B` | Ketenangan, kepercayaan layanan publik, dan netralitas (putih di atas `#0E5A6B`: **7,80:1**, PASS WCAG AA). |
| **Putih (`--surface`)** | `#FFFFFF` | Kejujuran data, keterbacaan tinggi, dan ruang bernapas. |
| **Kuning Suar (`--focus`)** | `#FFB703` | Aksen tunggal penanda arah & fokus (selaras cincin fokus keyboard ganda pada bagian 2.3). |
| **Tinta Gelap (`--ink`)** | `#10222B` | Khusus varian monokrom untuk cetak atau kontras tinggi. |

### 10.3 Lokasi Aset & Komponen

| Kebutuhan | Path File |
|---|---|
| Mark utama berwarna (`64×64`) | `public/brand/aksesku-mark.svg` |
| Mark monokrom (`64×64`, cetak/kontras tinggi) | `public/brand/aksesku-mark-mono.svg` |
| Lockup horizontal (latar terang) | `public/brand/aksesku-logo-horizontal.svg` |
| Lockup horizontal (latar gelap/teal) | `public/brand/aksesku-logo-dark.svg` |
| Favicon Next.js App Router | `src/app/icon.svg` |
| Komponen React (Header, Landing, Rail Peta, Login, Register) | `src/components/brand/AksesKuLogo.tsx` |

### 10.4 Aturan Penggunaan

- **Ukuran minimum:** `16×16px` untuk mark saja; `160px` lebar untuk lockup horizontal.
- **Ruang aman (clear space):** minimal `25%` lebar mark di sekeliling logo agar tidak berhimpitan dengan teks atau tepi layar.
- **Konsistensi:** gunakan file/komponen di atas tanpa mengubah proporsi, memutar bentuk, atau mengganti warna dengan warna di luar token bagian 2.
- **Latar gelap:** gunakan `public/brand/aksesku-logo-dark.svg` (bukan menaruh logo teks gelap di atas latar gelap).
