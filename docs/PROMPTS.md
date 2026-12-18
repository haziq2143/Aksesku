# Prompt Antigravity per peran dan hari (revisi Next.js + Prisma)

Selaras dengan PRD v2.0. Stack: Next.js App Router + TypeScript, React + Tailwind, Leaflet + OSM,
PostgreSQL, Prisma, Zod, Auth.js, Vercel. Satu aplikasi Next.js untuk frontend dan backend.

## Cara pakai

1. Satu agent = satu tugas = satu branch. Buka sesi baru per tugas.
2. Tempel prompt, ganti bagian `<...>`.
3. Minta rencana dulu, baca, setujui, baru biarkan agent menulis kode.
4. Setelah selesai: baca diff, jalankan aplikasi dan test, baru commit dan buka PR.
5. Jangan tempel isi `.env` atau kunci apa pun ke agent.
6. Cakupan dibekukan di P0. Jangan minta agent mengerjakan P1/P2 (foto, laporan rusak, sensori, ekspor, rute)
   sebelum alur peta → detail → kontribusi → moderasi → skor berjalan end-to-end.

Semua prompt diawali kalimat yang sama supaya agent membaca konteks:

> Baca `docs/CONTEXT.md`, `docs/CONTRACT.md`, dan `src/config/scoring.ts` dulu. Patuhi aturan wajib di CONTEXT.

## Kepemilikan folder (bagian dari CONTEXT)

| Peran | Boleh mengubah |
|---|---|
| INT | `README.md`, `.env.example`, `.github/`, `docs/`, konfigurasi deploy |
| BE | `prisma/`, `src/server/`, `src/app/api/`, `src/actions/`, `src/lib/`, `src/config/`, `src/auth.ts`, `src/middleware.ts`, `tests/` |
| FE | `src/components/`, `src/app/**/page.tsx` dan `layout.tsx`, `src/app/globals.css`, `public/`, `tailwind.config.ts` |

Aturan pemisahan: FE memanggil fungsi server yang bentuknya sudah ditulis di CONTRACT (server action atau
Route Handler). FE tidak mengimpor Prisma. BE tidak menyentuh komponen UI.

---

## Desain UI (jalankan paralel dengan Hari 1, polesan akhir di Hari 7)

Tujuan: tampilan tidak terlihat seperti templat bawaan, tapi tetap memenuhi syarat PRD bagian 11
(kontras memadai, navigasi keyboard, informasi tidak hanya lewat warna, nyaman di ponsel).

### Arah desain usulan (boleh diubah tim sebelum dikunci di `docs/DESIGN.md`)

| Aspek | Usulan | Alasan |
|---|---|---|
| Konsep | Peta adalah halaman utama. Ponsel: peta penuh + panel geser dari bawah (bottom sheet). Desktop: panel samping kiri + peta. | Alur utama pengguna adalah peta → detail; jangan dipindah ke halaman lain tanpa perlu. |
| Elemen yang diingat | Pemilih profil (kursi roda, tunanetra, tuli, lansia) sebagai kontrol besar berikon di atas peta; saat diganti, semua pin, skor, dan label ikut berubah. | Ini pembeda AksesKu: skor per profil. Satu elemen berani, sisanya tenang. |
| Palet awal | Latar abu-biru sangat terang `#F5F8F9`, teks `#10222B`, aksen utama biru-teal tua `#0E5A6B`, cincin fokus kuning tegas `#FFB703`. | Netral dan tenang, agar warna skor menonjol. |
| Warna label skor | Sangat aksesibel hijau-teal `#0B7A62`, Cukup kuning-zaitun `#8A7A00`, Terbatas oranye `#C2410C`, Sulit diakses ungu-plum `#7C2D6B`. Wajib dipasangkan dengan ikon berbeda bentuk (lingkaran centang, segitiga, belah ketupat, persegi silang) dan teks label. | Urutan hijau-merah tradisional sulit bagi buta warna; bentuk + teks menjadi penanda utama. Agent wajib memverifikasi rasio kontras AA untuk setiap pasangan teks/latar. |
| Huruf | Atkinson Hyperlegible untuk teks dan antarmuka (dirancang untuk keterbacaan low vision), dipasangkan dengan satu huruf judul yang jelas berbeda, mis. Bricolage Grotesque. Ukuran isi minimal 16px, panjang baris di bawah 80 karakter. | Cocok dengan audiens dan menjadi cerita desain di depan juri. |
| Bentuk | Radius sudut bertingkat sesuai hierarki (kontrol kecil, kartu, panel), bukan satu radius untuk semua. Bayangan hanya untuk elemen yang melayang (panel, popup). | Menghindari tampilan "kartu seragam". |
| Gerak | Hanya sebagai respons aksi (panel terbuka, status tersimpan). Hormati `prefers-reduced-motion`. Tanpa animasi masuk di setiap bagian. | Nyaman untuk pengguna sensitif gerak. |
| Bahasa tombol dan pesan | Kalimat huruf kecil biasa, kata kerja jelas ("Kirim penilaian", "Setujui", bukan "Submit"). Error menjelaskan apa yang salah dan cara memperbaikinya; keadaan kosong mengajak bertindak. | Pengguna adalah masyarakat umum, bukan pengembang. |

### UI-A: belum ada UI sama sekali → buat brief desain dulu

Branch: `docs/design-brief`

```text
Baca docs/CONTEXT.md, docs/CONTRACT.md, dan PRD dulu. Peran: Frontend (desain). Branch: docs/design-brief.
Belum ada UI. JANGAN menulis kode komponen pada tugas ini; hasilnya hanya docs/DESIGN.md.
Subjek: AksesKu, peta aksesibilitas fasilitas publik. Audiens: pengguna kursi roda, tunanetra, tuli/kurang dengar,
lansia dan pendamping, juga kontributor dan admin. Tugas utama layar: melihat skor yang bisa dipercaya untuk
profil tertentu, lalu memahami alasannya.
Isi docs/DESIGN.md:
1. Arah desain: mulai dari tabel "Arah desain usulan" yang saya lampirkan; usulkan perubahan hanya jika ada alasan konkret.
2. Token: 4-6 warna bernama dengan hex (termasuk 4 warna label skor + cincin fokus), peran huruf, skala tipografi,
   skala jarak, tingkat radius, dan tingkat bayangan. Ekspor sebagai variabel CSS/Tailwind.
3. Wireframe ASCII untuk tiga layar, masing-masing versi ponsel (360px) dan desktop (1280px):
   (a) peta + pemilih profil + panel hasil, (b) detail fasilitas (skor, batang kategori A-F, item bermasalah,
   indikator data), (c) form checklist 17 item. Tambahkan satu wireframe antrean moderasi admin.
   Sertakan perataan teks (rata kiri sebagai default).
4. Komponen yang dibutuhkan beserta keadaannya (default, fokus, aktif, nonaktif, error, kosong, memuat):
   ProfileSwitcher, ScoreBadge, PlaceCard, BottomSheet/SidePanel, CategoryBar, ChecklistItem (radio besar),
   DataQualityNote, StatusPill, Toast/Alert, EmptyState.
5. Aturan aksesibilitas yang harus lolos: kontras AA, ukuran target sentuh minimal 44px, fokus terlihat, tidak ada
   informasi hanya lewat warna, reduced motion, zoom 200% tanpa kehilangan konten.
6. Tinjau sendiri rencanamu: tandai bagian yang terasa seperti default generik (kartu seragam, label huruf kapital
   di atas setiap judul, gradien dekoratif, aksen satu kata di judul, animasi masuk di setiap bagian) dan ganti dengan
   pilihan yang spesifik untuk AksesKu. Tulis apa yang kamu ubah dan alasannya.
7. Teks antarmuka (microcopy) bahasa Indonesia untuk tombol, error, keadaan kosong, dan "Data terbatas".
Tanpa gambar stok atau aset luar. Huruf hanya dari Google Fonts yang sudah disebut di DESIGN.md.
Boleh mengubah: docs/. Jangan mengubah: src/, prisma/.
Berikan ringkasan rencana dulu dan tunggu persetujuan sebelum menulis file.
```

### UI-B: bangun sistem desain dari DESIGN.md

Branch: `feat/fe-design-system`

```text
Baca docs/CONTEXT.md, docs/CONTRACT.md, dan docs/DESIGN.md dulu.
Peran: Frontend. Branch: feat/fe-design-system.
Tugas:
1. Pindahkan token di DESIGN.md ke tailwind.config.ts dan src/app/globals.css (variabel CSS, mode terang saja).
   Muat huruf dengan next/font (self-host), sediakan fallback yang layak.
2. Bangun komponen di src/components/ui sesuai daftar di DESIGN.md, termasuk semua keadaannya.
   Komponen harus menerima data lewat props sesuai CONTRACT dan tidak mengimpor Prisma.
3. ScoreBadge: ikon bentuk berbeda + teks label + warna, tidak pernah warna saja.
4. Buat halaman /dev/components (hanya aktif di development) yang menampilkan semua komponen dan keadaannya
   untuk ditinjau cepat di ponsel.
5. Cek kontras setiap pasangan warna teks/latar dengan skrip atau perhitungan eksplisit; laporkan hasilnya
   dalam tabel di akhir. Perbaiki yang di bawah AA di token, bukan di komponen satu per satu.
Wajib: mobile-first, target sentuh minimal 44px, fokus keyboard jelas, prefers-reduced-motion dihormati.
Tidak menambah dependensi UI besar (mis. pustaka komponen penuh) tanpa persetujuan; ikon boleh dari satu paket ringan.
Boleh mengubah: src/components, src/app/globals.css, tailwind.config.ts, public/, halaman /dev/components.
Jangan mengubah: prisma/, src/server, src/actions, src/app/api.
Rencana singkat dulu.
```

### UI-C: sudah ada UI → audit dulu, baru percantik

Branch: `feat/fe-ui-polish`

```text
Baca docs/CONTEXT.md, docs/CONTRACT.md, dan docs/DESIGN.md (jika ada) dulu.
Peran: Frontend. Branch: feat/fe-ui-polish.
UI sudah berjalan. Tugas dilakukan dalam dua tahap; berhenti setelah tahap 1 dan tunggu persetujuan.
Tahap 1, audit (tanpa mengubah kode):
1. Jalankan aplikasi dan tinjau layar peta, detail fasilitas, form checklist, login, kontribusi saya, dan antrean admin
   pada lebar 360px, 768px, dan 1280px. Ambil tangkapan layar bila lingkunganmu mendukung.
2. Daftar temuan urut dari yang paling mengganggu: hierarki visual tidak jelas, teks atau target sentuh terlalu kecil,
   kontras di bawah AA, informasi hanya lewat warna, jarak dan perataan tidak konsisten, radius/bayangan seragam di semua elemen,
   komponen yang terasa templat, teks antarmuka yang teknis atau tidak konsisten, keadaan kosong/error/memuat yang hilang,
   popup peta yang padat, fokus keyboard tidak terlihat.
3. Usulkan perbaikan per temuan dengan perkiraan usaha (kecil/sedang/besar) dan pilih 5-8 perubahan berdampak terbesar.
Tahap 2, setelah saya setujui daftar:
4. Terapkan perubahan lewat token dan komponen bersama (bukan gaya satu-satu per halaman) agar konsisten.
5. Jangan mengubah bentuk data, nama field, route, atau server action. Jika butuh perubahan kontrak, tulis permintaan.
6. Tampilkan satu "elemen yang diingat" (pemilih profil yang mengubah seluruh tampilan peta) dan tahan dekorasi lain.
7. Tutup dengan tabel sebelum/sesudah per layar dan hasil cek kontras serta navigasi keyboard.
Boleh mengubah: src/components, halaman di src/app, globals.css, tailwind.config.ts, public/.
Jangan mengubah: prisma/, src/server, src/actions, src/app/api.
```

### UI-D: peta yang enak dilihat dan dipakai

Branch: `feat/fe-map-polish`

```text
Baca docs/DESIGN.md dan CONTRACT (GET /api/places) dulu. Peran: Frontend. Branch: feat/fe-map-polish.
Tugas: rapikan tampilan peta tanpa mengubah kontrak data.
1. Marker kustom (divIcon/SVG): bentuk berbeda per label skor + warna token, ukuran cukup besar untuk disentuh,
   tepi putih agar terbaca di atas tile OSM. Marker terpilih punya tanda yang jelas.
2. Klaster marker dengan angka yang kontras; saat zoom masuk, klaster terbuka halus.
3. Tile OSM boleh diredam dengan filter CSS ringan (kurangi saturasi) agar marker menonjol, selama teks nama jalan tetap terbaca.
   Pertahankan atribusi OpenStreetMap yang terlihat.
4. Klik marker membuka panel (bottom sheet di ponsel, panel samping di desktop), bukan popup kecil. Panel memuat nama,
   kategori, skor + label + ikon, indikator data (kontributor, kelengkapan, tanggal), dan tombol "Lihat rincian".
   Esc menutup panel dan fokus kembali ke marker.
5. Daftar hasil sebagai alternatif teks yang disinkronkan dengan peta (memilih item di daftar memusatkan peta).
6. Keadaan: memuat (kerangka), kosong ("Tidak ada tempat untuk filter ini. Coba ganti profil atau hapus kata kunci."),
   gagal (pesan dengan tombol "Coba lagi").
Boleh mengubah: src/components/map, src/app/page.tsx, globals.css. Jangan mengubah: prisma/, src/server, src/app/api.
Rencana singkat dulu.
```

### UI-E: tinjau UI di sesi baru (hanya laporan)

```text
Tinjau UI branch ini terhadap docs/DESIGN.md dan PRD bagian 11. Jangan mengubah kode, hanya laporkan.
Cek: kontras AA per pasangan warna, informasi yang hanya dibedakan lewat warna, target sentuh di bawah 44px,
urutan tab dan fokus terlihat, label dan fieldset/legend pada form, teks alternatif, perilaku di 360px dan zoom 200%,
reduced motion, konsistensi token (warna/jarak/radius yang ditulis langsung di komponen), konsistensi teks antarmuka,
dan bagian yang terlihat seperti tampilan default/generik. Urutkan temuan dari yang paling mengganggu pengguna.
```

### Letak di jadwal

| Hari | Prompt UI |
|---|---|
| 18 Des | UI-A (brief) paralel dengan INT/BE; setelah disetujui, FE memakai DESIGN.md di prompt fondasi |
| 19-20 Des | UI-B (sistem desain), lalu peta dan form memakai komponennya |
| 22 Des | UI-D (peta) setelah data nyata terhubung |
| 24 Des | UI-C (audit + percantik) dan UI-E (tinjau) bersama uji responsif dan aksesibilitas |

---

## Hari 1 (18 Des): kunci scope, repo, setup, deploy skeleton

### INT: dokumen konteks, README, template PR

Branch: `docs/setup-repo`

```text
Baca docs/CONTEXT.md terlebih dahulu (jika belum ada, buat dari PRD).
Peran: Integrator. Branch: docs/setup-repo.
Tugas:
1. Perbarui docs/CONTEXT.md agar sesuai PRD v2: stack Next.js + Prisma + PostgreSQL, ruang lingkup P0,
   aturan "jangan mulai P1 sebelum alur end-to-end jalan", tabel kepemilikan folder (INT/BE/FE),
   aturan wajib (validasi Zod di server, otorisasi role di server tiap aksi, Prisma hanya di server,
   rahasia hanya di env, tidak membuat mekanisme password sendiri).
2. Perbarui docs/CONTRACT.md menjadi kontrak untuk stack baru, tanpa mengarang di luar PRD:
   a. Enum: Role (VISITOR tidak disimpan, CONTRIBUTOR, ADMIN), SubmissionStatus (PENDING, APPROVED, REJECTED, SUPERSEDED),
      PlaceStatus (PENDING, APPROVED, REJECTED), AnswerValue (YES, PARTIAL, NO, UNKNOWN), ProfileCode
      (WHEELCHAIR, BLIND, DEAF, ELDERLY), PlaceSource (SEED, OSM, FIELD).
   b. Bentuk JSON GET /api/places (hanya field marker: id, name, category, lat, lng, score, label, color, icon,
      dataLimited) dengan query profile, q, category, bbox.
   c. Tanda tangan server action: submitChecklist, proposePlace, approveSubmission, rejectSubmission,
      approvePlace, rejectPlace (input, output, error).
   d. Bentuk data halaman detail (skor per profil, skor per kategori A-F, item bermasalah, jumlah kontributor,
      kelengkapan, tanggal pembaruan).
   e. Token label skor (hex dan ikon) untuk empat label di PRD bagian 9.
3. Tulis README.md: deskripsi singkat, stack, cara instal lokal (clone, npm install, salin .env.example ke .env,
   buat database PostgreSQL, npx prisma migrate dev, npx prisma db seed, npm run dev), dan bagian kosong untuk
   akun demo serta deployment (diisi nanti).
4. Tambahkan ke .env.example (nilai dikosongkan, beri komentar): DATABASE_URL, AUTH_SECRET, SEED_ADMIN_EMAIL,
   SEED_ADMIN_PASSWORD.
5. Tambahkan .github/pull_request_template.md berisi checklist Definition of Done: berjalan dari migrate + seed,
   sesuai CONTRACT, tidak mengubah folder orang lain, input divalidasi di server, otorisasi diperiksa di server,
   ada test atau uji ponsel, tidak ada rahasia ter-commit, penulis bisa menjelaskan kodenya.
Boleh mengubah: README.md, .env.example, .github/, docs/.
Jangan mengubah: src/, prisma/.
Berikan rencana singkat dulu dan tunggu persetujuan.
```

### INT: inisialisasi proyek dan deploy skeleton

Branch: `chore/init-next`

```text
Baca docs/CONTEXT.md dulu. Peran: Integrator. Branch: chore/init-next.
Tugas:
1. Inisialisasi Next.js (App Router, TypeScript, Tailwind, ESLint, folder src/) dan pasang dependensi:
   prisma, @prisma/client, zod, auth.js (next-auth v5 atau solusi auth teruji yang disepakati), leaflet,
   react-leaflet, vitest. Jangan menambah backend terpisah seperti NestJS.
2. Buat struktur folder sesuai tabel kepemilikan di CONTEXT (src/server, src/actions, src/components, src/config, tests).
3. Tambahkan skrip npm: dev, build, lint, test, db:migrate, db:seed.
4. Siapkan konfigurasi deploy Vercel dan catat langkahnya di docs/DEPLOY.md: variabel lingkungan yang dibutuhkan,
   dan perintah migrasi produksi (prisma migrate deploy). Deploy halaman kosong "AksesKu" sebagai skeleton.
Jangan mengisi fitur apa pun. Jangan menulis rahasia ke repo.
Rencana singkat dulu.
```

### BE: fondasi backend (Prisma + auth)

Branch: `feat/be-foundation`

```text
Baca docs/CONTEXT.md, docs/CONTRACT.md, dan src/config/scoring.ts dulu.
Peran: Backend. Branch: feat/be-foundation.
Konteks: proyek Next.js baru dari branch chore/init-next.
Tugas:
1. Tulis prisma/schema.prisma sesuai PRD bagian 13: User, PlaceCategory, Place, Criterion, Profile,
   CriterionProfileWeight, Submission, SubmissionAnswer, PlaceScore. Tambahkan relasi dan constraint:
   unique (submissionId, criterionId) pada jawaban, unique (placeId, profileId) pada PlaceScore,
   unique (criterionId, profileId) pada weight, index yang wajar untuk query peta.
   Model SubmissionPhoto dan IssueReport TIDAK dibuat sekarang (P1).
2. Buat src/lib/prisma.ts (singleton) yang hanya diimpor dari kode server.
3. Pasang Auth.js dengan provider kredensial (email + password) memakai hashing yang teruji (bcrypt atau argon2).
   Jangan membuat mekanisme password sendiri. Role disimpan di User dan masuk ke session.
4. Buat helper server requireUser() dan requireRole('ADMIN'), serta src/middleware.ts yang membatasi /admin/*.
   Pemeriksaan di middleware tidak menggantikan pemeriksaan di tiap server action.
5. Pastikan npx prisma migrate dev berjalan tanpa error. Jika gagal, jelaskan penyebabnya dan perbaiki
   di file backend (jangan mengubah isi kontrak).
Boleh mengubah: prisma/, src/lib, src/server, src/auth.ts, src/middleware.ts, src/app/api, package.json.
Jangan mengubah: src/components dan halaman UI.
Rencana singkat dulu. Setelah selesai, ringkas apa yang dibuat dan apa yang perlu diketahui FE.
```

### FE: fondasi tampilan

Branch: `feat/fe-foundation`

```text
Baca docs/CONTEXT.md, docs/CONTRACT.md, src/config/scoring.ts, dan docs/DESIGN.md (jika sudah ada, ikuti; jika belum, jalankan UI-A dulu) dulu.
Peran: Frontend. Branch: feat/fe-foundation.
Tugas:
1. Layout utama (src/app/layout.tsx): header dengan navigasi (Peta, Tambah lokasi, Masuk/Keluar, Admin bila admin),
   footer, mobile-first, tautan "lewati ke konten".
2. Token warna label skor persis seperti CONTRACT (hex dan ikon) sebagai variabel CSS.
   Komponen <ScoreBadge> yang menampilkan ikon + label teks + warna (warna tidak boleh jadi satu-satunya penanda).
3. Komponen <DataQualityNote> untuk "Data terbatas" (kelengkapan < 40% atau kontributor < 2) dan
   "Data belum tersedia".
4. Halaman kerangka tanpa data nyata: / (peta), /places/[id], /places/new, /places/[id]/contribute,
   /login, /register, /me/submissions, /admin.
Wajib: kontras teks minimal AA, fokus keyboard terlihat, label pada semua input.
Pisahkan Server Component dan Client Component dengan sengaja; tandai "use client" hanya jika perlu.
Boleh mengubah: src/components, halaman dan layout di src/app, globals.css, public/, tailwind.config.ts.
Jangan mengubah: prisma/, src/server, src/actions, src/app/api.
Rencana singkat dulu.
```

---

## Hari 2 (19 Des): schema, seed, peta dummy

### BE: seed kriteria dan profil, API peta

Branch: `feat/be-seed-api`

```text
Baca docs/CONTEXT.md, docs/CONTRACT.md, src/config/scoring.ts dulu.
Peran: Backend. Branch: feat/be-seed-api.
Tugas:
1. Isi src/config/scoring.ts dengan angka dari PRD bagian 8-9: 17 kriteria (A1-F2) beserta bobot dasar
   (jumlah harus 100), nilai jawaban (YES=1, PARTIAL=0,5, NO=0, UNKNOWN dikeluarkan), tabel multiplier per
   kategori dan profil, ambang label skor (80/60/40), ambang data terbatas (kelengkapan 40%, kontributor 2).
2. prisma/seed.ts: kategori tempat, 4 profil, kriteria, CriterionProfileWeight (turunkan dari config, termasuk
   aturan item khusus D1/B2 untuk tunanetra dan D3 untuk tuli), dan akun admin dari SEED_ADMIN_EMAIL/PASSWORD.
   Seed harus idempotent (upsert).
3. DemoPlaceSeeder terpisah: 10 lokasi dummy bernama "Tempat Contoh N" dengan koordinat di sekitar satu titik,
   source=SEED, status APPROVED. Jangan memakai nama fasilitas nyata.
4. GET /api/places (Route Handler) sesuai CONTRACT: validasi query dengan Zod, kembalikan HANYA field marker (FR-11),
   baca dari PlaceScore. Jika PlaceScore kosong, kembalikan dataLimited=true dan score=null (JANGAN mengarang skor).
   Hanya Place berstatus APPROVED yang tampil. Dukung bbox untuk membatasi data per viewport.
5. GET /api/categories dan GET /api/criteria.
6. Test (vitest) untuk validasi query dan bentuk respons.
Boleh mengubah: prisma/, src/server, src/app/api, src/config, tests.
Jangan mengubah: src/components dan halaman UI.
Rencana singkat dulu.
```

### FE: peta Leaflet

Branch: `feat/fe-map`

```text
Baca docs/CONTEXT.md, docs/CONTRACT.md (bagian GET /api/places), src/config/scoring.ts dulu.
Peran: Frontend. Branch: feat/fe-map.
Tugas: halaman peta (src/app/page.tsx dan komponen di src/components/map).
1. Komponen peta Client Component dengan Leaflet + tile OpenStreetMap. Muat dengan dynamic import (ssr: false)
   untuk menghindari error SSR. Perbaiki masalah ikon marker default Leaflet di bundler.
2. Ambil data dari satu konstanta URL: awalnya /mock/places.json, nanti /api/places?profile=<kode>&q=<teks>.
3. Marker berwarna sesuai field color dan punya penanda selain warna (ikon atau bentuk). Popup berisi nama,
   kategori, skor, label teks, tautan ke /places/{id}. Jika score null tampilkan "Data belum tersedia".
4. Pemilih profil (kursi roda, tunanetra, tuli, lansia) dan kolom cari nama; saat berubah muat ulang data.
5. Responsif di ponsel, bisa dioperasikan dengan keyboard, dan ada daftar teks lokasi sebagai alternatif peta.
6. Kirim bbox saat peta digeser/zoom (debounce) bila kontrak mendukungnya.
Boleh mengubah: src/components, src/app/page.tsx, public/mock.
Jangan mengubah: prisma/, src/server, src/app/api. Jika butuh endpoint atau field baru, tulis permintaannya.
Rencana singkat dulu.
```

### INT: templat data lokasi

Branch: `docs/seed-data`

```text
Baca docs/CONTEXT.md dulu. Peran: Integrator. Branch: docs/seed-data.
Tugas: buat docs/seed-locations.csv dengan kolom: name, category, address, lat, lng, source
(source: FIELD atau OSM atau SEED). Saya akan mengisi lokasi nyata sendiri; kamu hanya menyiapkan templat,
contoh 3 baris FIKTIF (diberi label contoh), dan skrip validasi CSV sederhana (cek kolom wajib,
rentang lat/lng, kategori dikenal, source valid, duplikat nama+koordinat). Target 15-20 lokasi yang
dapat diverifikasi tim. Jangan mengisi data fasilitas nyata dari ingatanmu dan jangan mengarang skor.
Boleh mengubah: docs/ dan scripts/. Jangan mengubah: src/, prisma/.
```

---

## Hari 3 (20 Des): auth, role, form kontribusi

### BE: kirim kontribusi

Branch: `feat/be-submissions`

```text
Baca docs/CONTEXT.md, docs/CONTRACT.md (server actions), src/config/scoring.ts dulu.
Peran: Backend. Branch: feat/be-submissions.
Tugas:
1. Server action submitChecklist(placeId, answers, notes): wajib login (requireUser), validasi Zod di server
   (setiap criterionId dikenal, value salah satu YES/PARTIAL/NO/UNKNOWN, notes dibatasi panjang),
   tolak jika Place tidak APPROVED. Buat Submission status PENDING.
2. FR-09: satu kontributor satu kontribusi aktif per lokasi. Saat submission baru dibuat, submission lama
   milik user itu untuk lokasi yang sama menjadi SUPERSEDED (riwayat tetap tersimpan, jangan dihapus).
   Lakukan dalam satu transaksi Prisma.
3. Server action proposePlace(data): validasi nama, kategori, alamat ringkas, lat/lng wajar; Place status PENDING,
   source FIELD, createdById dari session (jangan percaya field dari klien).
4. Rate limiting sederhana per user (mis. batas submission per jam) sesuai CONTRACT; kembalikan pesan error yang jelas.
5. Kembalikan hasil sebagai { ok, errors } agar FE dapat menampilkan error per field.
6. Test: sukses, validasi gagal, tamu ditolak, rate limit, superseded, user tidak bisa mengirim untuk Place PENDING.
Boleh mengubah: src/actions, src/server, prisma/ (migrasi bila perlu), tests.
Jangan mengubah: src/components dan halaman UI.
Perhatikan keamanan: IDOR, mass assignment, otorisasi, input tak tepercaya.
Rencana singkat dulu.
```

### FE: form kontribusi

Branch: `feat/fe-contribute-form`

```text
Baca docs/CONTEXT.md, docs/CONTRACT.md (kriteria dan server actions) dulu.
Peran: Frontend. Branch: feat/fe-contribute-form.
Tugas: /places/[id]/contribute dan /places/new.
1. Form checklist dibangun dari data kriteria: per kategori (A-F) satu fieldset dengan legend; tiap item punya
   4 pilihan (Ya, Sebagian, Tidak, Tidak tahu) sebagai radio besar yang mudah disentuh di ponsel; helpText tampil.
   Target pengisian sekitar 3 menit: tampilkan progres (mis. "9 dari 17 terisi").
2. Panggil server action submitChecklist; tampilkan error per field dari hasil { ok, errors }, pertahankan input,
   tampilkan status sukses "Menunggu moderasi".
3. Form tambah lokasi: pilih titik dengan mengklik peta Leaflet (lat/lng terisi otomatis), nama, kategori, alamat.
4. Halaman /me/submissions: daftar kontribusi milik sendiri dengan status PENDING/APPROVED/REJECTED/SUPERSEDED
   (teks + ikon, bukan warna saja).
5. Tamu yang membuka halaman ini diarahkan ke login dengan callback kembali.
Validasi sisi klien hanya kemudahan; server tetap sumber kebenaran.
Wajib: mobile-first, label pada semua input, fieldset/legend untuk grup radio, fokus keyboard jelas.
Tidak ada upload foto (P1).
Boleh mengubah: src/components, halaman di src/app. Jangan mengubah: prisma/, src/server, src/actions.
Nama field harus persis seperti CONTRACT. Rencana singkat dulu.
```

---

## Hari 4 (21 Des): persistensi dan ScoreService

### BE: ScoreService + unit test

Branch: `feat/be-scoring`

```text
Baca docs/CONTEXT.md, docs/CONTRACT.md (bagian skor), src/config/scoring.ts, dan PRD bagian 8-9 dulu.
Peran: Backend. Branch: feat/be-scoring.
Tugas:
1. src/server/score/ScoreService.ts (modul domain murni, TANPA impor Prisma, TANPA impor UI):
   a. Konsensus per item: nilai_item = Σ(nilai_jawaban × bobot_kontributor) / Σ(bobot_kontributor);
      hanya kontribusi APPROVED; UNKNOWN diabaikan. Bobot kontributor default 1,0 untuk semua
      (bobot lanjutan 1,5/2,0 dan peluruhan 12 bulan disiapkan di config tetapi nonaktif lewat flag).
   b. Skor profil: Skor_p = Σ(bobot_item × multiplier_p × nilai_item) / Σ(bobot_item × multiplier_p) × 100,
      hanya item yang punya jawaban valid.
   c. Skor per kategori A-F, kelengkapan (% item dengan jawaban valid), jumlah kontributor,
      dataLimited (kelengkapan < 40% atau kontributor < 2), label skor.
   d. Daftar item bermasalah (nilai_item < 1) untuk tampilan detail.
   Semua angka dari config, jangan hardcode.
2. src/server/score/recalculatePlace.ts: ambil submission APPROVED milik satu Place lewat Prisma,
   panggil ScoreService, upsert PlaceScore untuk keempat profil. Dipanggil saat submission menjadi APPROVED
   atau berubah dari APPROVED (dipakai oleh moderasi nanti).
3. Unit test (vitest): kasus normal dengan hitungan tangan yang kamu tuliskan di komentar test,
   data kosong (tanpa kontribusi → tanpa skor), semua UNKNOWN, kontribusi REJECTED/PENDING tidak dihitung,
   satu kontributor (dataLimited), batas label 39/40/59/60/79/80, dan multiplier khusus D1/B2/D3.
4. Hapus perilaku dummy di /api/places; baca dari PlaceScore.
Aturan ambigu: PRD menyebut D1/B2 "bobot utama" untuk tunanetra dan D3 untuk tuli, dan multiplier 0,3 untuk
profil lain. Jika cara menerapkannya (mengganti atau mengalikan multiplier kategori) tidak jelas di CONTRACT,
TANYAKAN dan usulkan perubahan CONTRACT; jangan menebak.
Boleh mengubah: src/server, src/config, tests. Jangan mengubah: src/components dan halaman UI.
Rencana singkat dulu.
```

### FE: halaman detail

Branch: `feat/fe-place-detail`

```text
Baca docs/CONTEXT.md dan docs/CONTRACT.md (bentuk data detail) dulu.
Peran: Frontend. Branch: feat/fe-place-detail.
Tugas: src/app/places/[id]/page.tsx dengan bentuk data persis seperti CONTRACT.
1. Ringkasan atas: nama, kategori, alamat, <ScoreBadge> untuk profil aktif (dari query ?profile=), ringkasan
   skor keempat profil, jumlah kontributor, persentase item terisi, tanggal pembaruan terakhir.
2. <DataQualityNote> "Data terbatas" / "Data belum tersedia" sesuai aturan PRD. Skor tidak boleh tampil
   sebagai sertifikasi resmi: sertakan keterangan singkat.
3. Skor per kategori A-F sebagai batang horizontal dengan angka dan label teks.
4. Daftar "Yang perlu diperhatikan" dari item bermasalah, memakai label kriteria.
5. Tombol "Tambah kontribusi" ke /places/{id}/contribute.
Selama data nyata belum siap, pakai data dummy lokal berbentuk sama dengan kontrak dan beri komentar TODO.
Wajib: responsif, kontras cukup, tidak mengandalkan warna saja.
Boleh mengubah: src/components, halaman di src/app. Jangan mengubah: prisma/, src/server, src/actions.
Rencana singkat dulu.
```

---

## Hari 5 (22 Des): detail nyata, pencarian, filter

### BE: query detail dan pencarian

Branch: `feat/be-place-detail`

```text
Baca docs/CONTEXT.md, docs/CONTRACT.md dulu. Peran: Backend. Branch: feat/be-place-detail.
Tugas:
1. Fungsi server getPlaceDetail(id, profile) yang mengembalikan bentuk data detail sesuai CONTRACT
   (skor per profil, skor per kategori, item bermasalah, kontributor, kelengkapan, updatedAt) dari PlaceScore
   dan data kontribusi APPROVED. Place yang tidak APPROVED mengembalikan not found, kecuali untuk pembuatnya/admin.
2. Perluas GET /api/places: filter q (nama, case-insensitive), category, profile, bbox, batas jumlah hasil
   (pagination atau limit) agar peta tidak berat.
3. Pastikan tidak ada field sensitif (email pengguna, catatan privat) yang bocor ke respons publik.
4. Test untuk pencarian, filter, dan Place non-APPROVED.
Boleh mengubah: src/server, src/app/api, tests. Jangan mengubah: src/components dan halaman UI.
Rencana singkat dulu.
```

### FE: integrasi data nyata

Branch: `feat/fe-integrate-places`

```text
Baca docs/CONTEXT.md dan docs/CONTRACT.md dulu. Peran: Frontend. Branch: feat/fe-integrate-places.
Tugas:
1. Ganti sumber data peta dari /mock/places.json ke /api/places dengan parameter profile, q, category.
2. Halaman detail memakai getPlaceDetail (Server Component), buang data dummy.
3. Tambah filter kategori dan pencarian yang tetap berfungsi dengan keyboard dan pembaca layar
   (hasil pencarian diumumkan lewat aria-live).
4. Keadaan kosong/error/loading yang jelas untuk peta dan daftar.
Boleh mengubah: src/components, halaman di src/app. Jangan mengubah: prisma/, src/server, src/app/api.
Rencana singkat dulu.
```

---

## Hari 6 (23 Des): moderasi admin

### BE: moderasi dan recalculate

Branch: `feat/be-moderation`

```text
Baca docs/CONTEXT.md, docs/CONTRACT.md dulu. Peran: Backend. Branch: feat/be-moderation.
Tugas:
1. Server action approveSubmission, rejectSubmission, approvePlace, rejectPlace. Semuanya memanggil
   requireRole('ADMIN') di dalam aksi (bukan hanya di middleware), validasi id dengan Zod.
2. approveSubmission: ubah status ke APPROVED lalu jalankan recalculatePlace dalam satu transaksi/alur aman.
   rejectSubmission: ubah ke REJECTED; jika sebelumnya APPROVED, recalculate ulang.
   Submission yang sudah SUPERSEDED tidak dapat disetujui.
3. approvePlace/rejectPlace mengubah status Place; Place baru yang disetujui belum punya skor (tampil "Data belum tersedia").
4. Fungsi getModerationQueue() (admin saja): daftar PENDING untuk submission dan place, urut terlama dulu,
   termasuk jawaban dan catatan.
5. Test: non-admin ditolak, approve memperbarui PlaceScore, reject tidak mengubah skor, idempotensi.
Boleh mengubah: src/actions, src/server, tests. Jangan mengubah: src/components dan halaman UI.
Rencana singkat dulu.
```

### FE: antrean moderasi

Branch: `feat/fe-admin-queue`

```text
Baca docs/CONTEXT.md dan docs/CONTRACT.md dulu. Peran: Frontend. Branch: feat/fe-admin-queue.
Tugas: /admin (hanya admin; tampilkan pesan akses ditolak untuk non-admin).
1. Dua tab/bagian: Kontribusi checklist dan Pengajuan lokasi, masing-masing daftar PENDING.
2. Detail tiap item: pengaju, lokasi, jawaban per kriteria (bandingkan dengan skor saat ini bila ada), catatan.
3. Tombol Setujui/Tolak memanggil server action; konfirmasi sebelum tolak; umumkan hasil lewat aria-live;
   daftar diperbarui tanpa reload penuh.
4. Pratinjau perubahan skor tidak wajib; jangan menghitung skor di sisi klien.
Wajib: responsif, keyboard, status memakai teks + ikon.
Boleh mengubah: src/components, halaman di src/app/admin. Jangan mengubah: prisma/, src/server, src/actions.
Rencana singkat dulu.
```

---

## Hari 7 (24 Des): integrasi, data, responsif dan aksesibilitas

### INT: uji end-to-end dan input data

Branch: `chore/e2e-data`

```text
Baca docs/CONTEXT.md dan docs/CONTRACT.md dulu. Peran: Integrator. Branch: chore/e2e-data.
Tugas:
1. Tulis docs/E2E_CHECKLIST.md: langkah uji manual alur pengunjung (peta → filter profil → detail → penjelasan skor),
   kontributor (daftar → login → isi checklist → lihat status), admin (antrean → setujui → skor berubah),
   plus kasus tepi (tamu dilarang berkontribusi, non-admin ke /admin, data kosong, revisi menggantikan kontribusi lama).
2. Buat skrip scripts/import-seed-locations.ts yang memvalidasi docs/seed-locations.csv lalu memasukkannya ke database
   sebagai Place APPROVED dengan source sesuai kolom, tanpa membuat skor.
3. Buat docs/A11Y_CHECKLIST.md: kontras, navigasi keyboard, label form, informasi tidak hanya lewat warna,
   uji di lebar ponsel 360px, zoom 200%.
Jangan mengubah kode aplikasi; laporkan bug sebagai daftar temuan berurut tingkat risiko.
Rencana singkat dulu.
```

---

## Hari 8-9 (25-26 Des): deploy dan dokumentasi

### INT: deploy produksi

Branch: `chore/deploy`

```text
Baca docs/CONTEXT.md dan docs/DEPLOY.md dulu. Peran: Integrator. Branch: chore/deploy.
Tugas: pandu dan rapikan deploy produksi di Vercel dengan PostgreSQL terkelola:
1. Daftar variabel lingkungan produksi (tanpa nilai) dan langkah menjalankan prisma migrate deploy serta seed
   (admin demo + kriteria/profil; lokasi demo dipisah).
2. Periksa: tidak ada rahasia di repo atau riwayat git, AUTH_SECRET produksi berbeda dari lokal,
   koneksi database memakai pooling yang kompatibel dengan Prisma di serverless.
3. Perbarui docs/DEPLOY.md dengan langkah yang benar-benar dipakai dan cara rollback.
Jangan menempelkan nilai rahasia ke chat.
Rencana singkat dulu.
```

### INT: README dan materi proposal

Branch: `docs/readme-proposal`

```text
Baca docs/CONTEXT.md dan PRD dulu. Peran: Integrator. Branch: docs/readme-proposal.
Tugas:
1. Lengkapi README: setup, migrasi, seed, akun demo, deployment, struktur folder, cara menjalankan test.
2. Buat docs/SCORING.md: penjelasan rumus skor, alasan bobot dan multiplier, contoh hitung tangan,
   dan penegasan bahwa skor bukan sertifikasi resmi.
3. Buat docs/QNA_JURI.md: jawaban singkat untuk "bagaimana skor dihitung, bagaimana data divalidasi,
   bagaimana mencegah spam, mengapa bobot dipilih, bagaimana menangani data yang belum cukup".
4. Jangan mencantumkan klaim komparatif terhadap produk lain atau klaim ukuran teknis standar
   yang belum diverifikasi ke acuan resmi; tandai sebagai "perlu verifikasi".
Boleh mengubah: README.md, docs/. Jangan mengubah: src/, prisma/.
```

---

## Prompt umum

### Review diff sebelum PR (jalankan di sesi baru)

```text
Review perubahan di branch ini terhadap docs/CONTEXT.md dan docs/CONTRACT.md.
Cek: bentuk data sesuai kontrak, file di luar folder tugas, dependensi baru, validasi Zod di server,
otorisasi role di setiap server action/route handler, keamanan (XSS, IDOR, mass assignment, CSRF pada aksi,
kebocoran field di respons API), impor Prisma di kode klien, rahasia yang ikut ter-commit,
dan bagian yang sulit dibaca. Urutkan temuan dari yang paling berisiko.
Jangan mengubah kode, hanya laporkan.
```

### Minta penjelasan (supaya paham untuk sesi juri)

```text
Jelaskan file <path> baris demi baris seolah ke mahasiswa yang akan ditanya juri.
Sebutkan: tujuan, alur data, keputusan desain, dan tiga pertanyaan yang mungkin ditanyakan juri beserta jawabannya.
```

### Ketika agent mengubah banyak file di luar tugas

```text
Batalkan perubahan di luar folder <folder tugas>. Kembalikan file itu ke kondisi main (git checkout main -- <path>).
Jelaskan mengapa perubahan itu kamu anggap perlu; jika memang perlu, tulis sebagai permintaan kepada pemilik folder.
```

### Ketika kontrak kurang

```text
Kontrak untuk <hal> belum cukup jelas. Jangan mengarang. Tulis usulan perubahan untuk docs/CONTRACT.md
(bagian, isi lama, isi baru, alasan) agar bisa saya bawa ke tim.
```

### Ketika agent mengusulkan fitur P1/P2

```text
Fitur itu ada di P1/P2 di PRD (foto bukti, laporan rusak, sensori, ekspor, rute). Jangan dikerjakan.
Selesaikan dulu tugas P0 di branch ini. Catat idenya di docs/BACKLOG.md saja.
```

### Ketika migrasi Prisma bermasalah

```text
Jelaskan penyebab error migrasi ini tanpa menjalankan migrate reset di database yang berisi data.
Usulkan perbaikan di prisma/schema.prisma atau file migrasi baru. Jangan mengedit migrasi yang sudah di-commit
dan sudah dipakai anggota lain; buat migrasi baru.
```
