# Checklist Aksesibilitas & Responsif (A11Y) — AksesKu

Acuan pemeriksaan aksesibilitas dasar (WCAG 2.1 Level AA, PRD §11, dan `docs/DESIGN.md` §6) sebelum pengumpulan.

---

## 1. Kontras Warna WCAG 2.1 AA (Terverifikasi Otomatis)

Seluruh 20 pasangan token warna di `src/app/globals.css` sudah diverifikasi rasio kontrasnya:

| Pasangan Token | Hex (Teks / Latar) | Rasio | Standar | Status |
|---|---|---:|---:|---|
| `--ink` di `--canvas` / `--surface` | `#10222B` / `#F5F8F9` & `#FFFFFF` | 15,30:1 / 16,33:1 | 4,5:1 | Lulus |
| `--ink-muted` di `--canvas` / `--surface` | `#455A64` / `#F5F8F9` & `#FFFFFF` | 6,79:1 / 7,24:1 | 4,5:1 | Lulus |
| Putih di `--primary` | `#FFFFFF` / `#0E5A6B` | 7,80:1 | 4,5:1 | Lulus |
| `--ink` di `--primary-tint` | `#10222B` / `#E5F1F3` | 14,16:1 | 4,5:1 | Lulus |
| `--line-strong` di `--canvas` / `--surface` | `#7B909A` / `#F5F8F9` & `#FFFFFF` | 3,12:1 / 3,33:1 | 3,0:1 (UI) | Lulus |
| Sangat aksesibel (solid / tint) | `#FFFFFF` di `#0B7A62` / `#10222B` di `#E3F3EE` | 5,28:1 / 14,25:1 | 4,5:1 | Lulus |
| Cukup aksesibel (solid / tint) | `#FFFFFF` di `#6E6200` / `#10222B` di `#F6F0C8` | 6,16:1 / 14,17:1 | 4,5:1 | Lulus |
| Aksesibilitas terbatas (solid / tint) | `#FFFFFF` di `#B33A08` / `#10222B` di `#FCE6DA` | 5,96:1 / 13,59:1 | 4,5:1 | Lulus |
| Sulit diakses (solid / tint) | `#FFFFFF` di `#7C2D6B` / `#10222B` di `#F3E1EF` | 8,59:1 / 13,09:1 | 4,5:1 | Lulus |
| Data belum tersedia (solid / tint) | `#FFFFFF` di `#455A64` / `#10222B` di `#E8EEF0` | 7,24:1 / 13,94:1 | 4,5:1 | Lulus |

---

## 2. Informasi Tidak Hanya Lewat Warna

- [ ] 5 tingkat skor memakai 5 bentuk geometris berbeda (lingkaran centang, segitiga tanda seru, belah ketupat garis, persegi silang, lingkaran putus tanda tanya) + teks label + angka.
- [ ] Status moderasi (`Menunggu moderasi`, `Disetujui`, `Ditolak`, `Digantikan`) memakai ikon berbeda + teks label.
- [ ] Batang kategori A–F selalu menampilkan angka skor dan `(answered/total item)`, bukan warna batang saja.
- [ ] Pilihan radio aktif pada form checklist ditandai border 2px `--primary`, latar tint, dan ikon centang.

---

## 3. Navigasi Keyboard & Fokus Terlihat

- [ ] Tekan `Tab` di awal halaman memunculkan tautan **"Lewati ke konten"** (`#main-content`).
- [ ] Semua tombol, link, input, radio, tab, dan select menampilkan cincin fokus ganda (`3px #10222B` + `6px #FFB703`); tidak ada `outline: none` tanpa pengganti.
- [ ] Di `/map`, tersedia tautan keyboard **"Lewati peta ke daftar tempat"** agar fokus tidak terjebak di marker peta.
- [ ] Tekan `/` di `/map` memfokuskan kolom cari; tekan `Esc` menutup panel inspector tempat.
- [ ] Seluruh alur utama dapat diselesaikan tanpa mouse: `/` → `/map` → pilih profil → pilih tempat → `/places/[id]` → `/places/[id]/contribute` → kirim.

---

## 4. Pembaca Layar & Mode Suara

- [ ] Semua input punya `<label>` eksplisit; 17 item checklist dikelompokkan dalam `<fieldset>` + `<legend>`; pesan error terkait dengan `aria-describedby` & `role="alert"`.
- [ ] Perubahan profil, jumlah hasil pencarian, pemilihan tempat di `/map`, deteksi GPS di `/places/new`, dan hasil moderasi di `/admin` diumumkan lewat `aria-live`.
- [ ] **Mode suara bawaan web** (`Alt + S` / tombol di header & rail `/map`) dan tombol **Bacakan ringkasan/rincian** berjalan dengan suara Bahasa Indonesia (opt-in, tidak *auto-play*, dapat dihentikan via `Ctrl` / tombol **Diam**).
- [ ] Uji 5 menit dengan Windows Narrator (`Win + Ctrl + Enter`) atau NVDA di alur `/map` → `/places/[id]`.

---

## 5. Responsif (360px), Target Sentuh, Zoom 200%, & Reduced Motion

- [ ] Target sentuh tombol, link navigasi, radio kartu (`56px`), kontrol zoom, dan tombol tutup minimal `44×44px`.
- [ ] Uji lebar ponsel **360px**, tablet **768px**, dan desktop **1280px** pada `/`, `/map`, `/places/[id]`, `/places/[id]/contribute`, `/places/new`, `/login`, `/me/submissions`, `/admin` — tidak ada scroll horizontal pada konten teks.
- [ ] Uji **Zoom browser 200%** — seluruh teks & tombol tetap terbaca tanpa tumpang tindih atau terpotong.
- [ ] Aktifkan `prefers-reduced-motion: reduce` di OS/DevTools → semua transisi/animasi langsung instan (0ms).
