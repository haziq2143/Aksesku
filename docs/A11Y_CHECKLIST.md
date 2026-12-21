# Checklist Aksesibilitas — AksesKu (H7)

Tanggal audit: 20–21 Desember 2026  
Acuan: `docs/DESIGN.md` §2.3, §2.6, §6, §7, dan §9.

> **Kejujuran status:** audit ini berbasis pembacaan kode, perbaikan yang diterapkan, unit test, build, dan HTTP lokal (status 200/400/redirect). **Tidak ada pengujian pembaca layar, axe, pengukuran kontras otomatis, pengukuran zoom 200%/320px, atau verifikasi visual di browser nyata yang dijalankan pada sesi ini.** Status "Kode ditinjau" bukan pengganti uji manual.

## Perbaikan yang diterapkan pada sesi ini

| Area | Temuan | Perbaikan |
|---|---|---|
| Target sentuh | Tombol hapus pencarian rail `36px`, hapus pencarian mobile `40px`, handle bottom sheet `32px`, tombol zoom peta `36px`, tautan "Nilai/Rincian" kartu peta `36px`, tombol tutup inspector `36px`, tombol profil landing `36px`, beberapa kontrol `min-h-10` di explorer/`/me/submissions` | Dinaikkan ke `44px` (`h-11`/`min-h-11`/`h-11 w-11`); padding input disesuaikan agar teks tidak tertutup |
| Fokus keyboard checklist | Input radio `sr-only`; fokus keyboard tidak terlihat pada label opsi | `.checklist-option:has(input:focus-visible)` dengan cincin fokus ganda sesuai token `--focus`/`--ink` |
| Struktur heading & skip link | `<main>` belum dapat menerima fokus | `<main id="main-content" tabIndex={-1}>`; skip link di `SiteHeader` sudah ada |
| Semantik kontrol profil | Tombol pilih profil di halaman detail dan landing belum menandai pilihan | `ProfileSwitcher` memakai `useId` unik, `role="radiogroup"`/`role="radio"`, roving `tabIndex`, navigasi panah/Home/End, penanganan disabled, dan live region; tombol profil rail desktop juga radiogroup roving-focus |
| Peta & marker | Marker belum punya peran/nama aksesibel; zoom tersembunyi di mobile | Marker `role="button"`, `aria-label` (nama + skor/label), `aria-pressed`, ID stabil `map-marker-<id>`, `data-place-id`; cincin fokus marker; kontrol zoom terlihat di mobile dengan grup berlabel dan posisi aman |
| Escape & pemulihan fokus | Fokus tidak dikembalikan dengan andal setelah inspector/detail/legenda ditutup | `FloatingPlaceInspector` & `PlaceQuickDetail` memfokuskan kontrol saat terbuka dan menutup via Escape; explorer mengembalikan fokus ke pemicu terlihat (kartu/marker/toggle sheet) atau kontainer peta; `MapLegend` punya `aria-controls`, panel ID, Escape, dan pemulihan fokus |
| Paritas mobile | Mobile tidak punya filter kategori, error/retry, atau state memuat/kosong yang memadai; risiko data basi | Filter kategori + reset, alert error + tombol coba lagi, skeleton/empty/error, data dikosongkan saat fetch gagal, tanpa auto-pilih lokasi pertama |
| Sinkronisasi URL | Filter tidak tercermin di URL | `/map` memvalidasi `?profile=&category=` di server; explorer & detail menyinkronkan via `window.history.replaceState` tanpa reload |
| Reduced motion | Scroll otomatis form memakai `behavior: "smooth"` | Helper `src/lib/scroll.ts` memilih `auto` bila `prefers-reduced-motion: reduce` |
| Peta | Nama tempat dimasukkan ke HTML DivIcon Leaflet | Di-escape (`src/components/map/pin-html.ts`) untuk mencegah injeksi HTML; teks alternatif memakai angka skor konsisten |
| Kejelasan skor & data | Pembulatan bisa melewati ambang label; data simulasi landing berisiko disangka nyata | `toDisplayScore` floor setelah 2 desimal; landing berlabel "Data contoh (simulasi)", kategori nyata, CTA ke `/map` fasilitas nyata |

## Checklist kriteria DESIGN §6

| Kriteria | Status | Bukti / catatan |
|---|---|---|
| Kontras teks ≥ 4,5:1 (teks besar ≥ 3:1), batas kontrol/ikon bermakna ≥ 3:1 | **Belum diuji** | Token warna mengikuti DESIGN; rasio aktual belum diukur dengan alat pada sesi ini; perlu audit axe/contrast di browser |
| Tidak ada informasi hanya lewat warna | Kode ditinjau | Label skor selalu bertekst, bentuk ikon berbeda per label, status memakai teks; verifikasi visual **Belum diuji** |
| Semua fungsi keyboard; urutan tab visual; skip link di awal | Kode ditinjau | Skip link ada; `ProfileSwitcher` roving focus; marker `role=button`; Escape pada panel/legenda; uji Tab nyata **Belum diuji** |
| Fokus selalu terlihat (DESIGN §2.3) | Kode ditinjau | `:focus-visible` global + `.checklist-option:has(input:focus-visible)` + cincin marker; uji browser **Belum diuji** |
| Target sentuh ≥ 44×44px | Kode ditinjau | Kontrol utama yang teridentifikasi sudah 44px; sisa ikon dekoratif/non-interaktif tidak dihitung; uji perangkat **Belum diuji** |
| Setiap input punya `<label>`; grup radio `fieldset` + `legend`; error `aria-describedby` | Kode ditinjau | `FormFields`, `ChecklistItem`, `ChecklistForm`, `ProfileSwitcher` ditinjau; uji screen reader **Belum diuji** |
| Perubahan dinamis diumumkan (`aria-live`) | Kode ditinjau | `ToastAlert` memakai `role="alert"/"status"`, `ProfileSwitcher` punya live region; area skor detail/error map belum diuji dengan SR |
| Peta punya alternatif teks lengkap dengan fungsi setara | Kode ditinjau | Daftar hasil desktop + bottom sheet mobile + filter kategori tersedia; marker berlabel dan dapat difokuskan; uji interaksi **Belum diuji** |
| Zoom 200% dan lebar 320px tanpa kehilangan konten/scroll horizontal (kecuali peta) | **Belum diuji** | Kelas responsif ada; tidak ada pengukuran viewport nyata pada sesi ini |
| `prefers-reduced-motion` dihormati | Kode ditinjau | Media query global + helper scroll; uji setelan OS **Belum diuji** |
| Atribusi OpenStreetMap tetap terlihat | Kode ditinjau | TileLayer memakai atribusi OSM bawaan; verifikasi visual **Belum diuji** |

## Catatan audit UI-C/UI-E

- Peta mobile: toggle bottom sheet mengaitkan `aria-expanded` dengan `aria-controls="mobile-place-list"`; filter kategori/reset dan error/retry tersedia; tombol hapus, handle sheet, zoom, dan legenda memenuhi target 44px; legenda dapat ditutup dengan Escape.
- Marker peta: `aria-label`/`aria-pressed`/ID stabil; fokus keyboard terlihat; tidak ada lokasi yang dipilih otomatis saat halaman dimuat.
- Halaman detail: tombol perbandingan profil memakai `aria-pressed`; angka skor memakai `toDisplayScore`; `PlaceDetailClient` menyinkronkan `?profile=`.
- Landing: tombol profil/pratinjau memakai `min-h-11` dan state pilihan; data simulasi dilabeli eksplisit dan tidak menautkan ke `/places/contoh-*`.
- **Belum diverifikasi:** axe/contrast, urutan fokus aktual di browser, pembaca layar NVDA/VoiceOver, zoom 200%, tampilan 320px, perilaku bottom sheet/touch di perangkat nyata, dan pengumuman live region.

## Prosedur uji manual yang masih harus dijalankan

1. Jalankan aplikasi dengan data lokal/preview (gunakan `npm run db:seed:demo` hanya untuk data fiktif lokal bila perlu).
2. Uji keyboard-only pada `/`, `/map`, `/places/[id]`, `/places/[id]/contribute`, `/places/new`, `/me/submissions`, `/admin`: Tab ke skip link, pilih profil dengan panah/Home/End, pilih marker via Enter/Space, buka/tutup legenda/inspector/bottom sheet dengan Escape dan pastikan fokus kembali.
3. Uji screen reader (NVDA atau VoiceOver): pilih profil (pengumuman live region), submit checklist invalid/valid, buka-tutup bottom sheet, umumkan toast/error.
4. Uji lebar 320px dan zoom browser 200% pada semua halaman utama; catat overflow horizontal di luar peta.
5. Uji `prefers-reduced-motion: reduce` dan pastikan transisi/scroll halus berhenti.
6. Jalankan axe DevTools atau Lighthouse Accessibility; simpan skor dan daftar pelanggaran sebagai bukti.
