# AksesKu — Kontrak Data (Backend & Frontend)

Dokumen ini adalah sumber kebenaran bentuk data, enum, endpoint JSON, Server Actions, aturan bisnis scoring, dan izin peran antara Backend (BE) dan Frontend (FE).

**Aturan perubahan:** ubah kontrak terlebih dahulu melalui PR kecil berlabel `kontrak`, ditinjau BE dan FE, baru implementasikan di kode. Jangan mengubah bentuk data secara sepihak.

> **Cakupan aktif:** MVP P0 + fitur P1 `IssueReport` (Laporan Hambatan & Fasilitas Rusak) di Next.js App Router, TypeScript, Prisma, PostgreSQL, Zod, Auth.js v5 + `bcryptjs`, Leaflet + OSM. Fitur P1 lain (`SubmissionPhoto`, klaster >50 marker) dan P2 (sensori, rute, ekspor) tetap ditunda.

---

## 1. Konvensi Umum

- **Bahasa antarmuka (UI & pesan error):** Bahasa Indonesia (mengacu pada microcopy di `docs/DESIGN.md`).
- **Kode, kolom database, enum, dan key JSON:** Bahasa Inggris.
- **Format JSON API (`/api/*`):** `snake_case`.
- **Tipe ID entitas (terkunci):** `string` berbasis CUID (`@id @default(cuid())` di Prisma) untuk seluruh model (`User`, `PlaceCategory`, `Place`, `Criterion`, `Profile`, `Submission`, `SubmissionAnswer`, `PlaceScore`).
- **Format waktu API:** ISO 8601 string dengan zona waktu/UTC, misalnya `2026-12-20T10:15:00.000Z` atau `2026-12-20T10:15:00+07:00`.
- **Visibilitas publik:**
  - Hanya `Place` berstatus `APPROVED` yang tampil di peta, API publik, dan halaman detail publik.
  - Hanya `Submission` berstatus `APPROVED` yang masuk perhitungan `PlaceScore`.
- **Keamanan:** Semua operasi tulis (Server Actions / mutasi) wajib memvalidasi payload dengan Zod dan memeriksa autentikasi/otorisasi di server.
- **Aksesibilitas & transparansi:** Warna tidak pernah menjadi satu-satunya penanda (selalu sertakan bentuk ikon + teks label). Skor AksesKu adalah hasil checklist kontributor yang dimoderasi, bukan sertifikasi resmi.

---

## 2. Enum dan Konstanta MVP (Terkunci)

### 2.1 Enum Prisma vs Representasi API/Query

| Konsep | Enum Prisma / Kode Server (`UPPERCASE`) | Nilai Query / JSON API (`lowercase`) | Keterangan |
|---|---|---|---|
| `Role` | `CONTRIBUTOR`, `ADMIN` | `contributor`, `admin` | Pengunjung/tamu = belum login (tidak disimpan di DB) |
| `SubmissionStatus` | `PENDING`, `APPROVED`, `REJECTED`, `SUPERSEDED` | `pending`, `approved`, `rejected`, `superseded` | Hanya `APPROVED` yang dihitung dalam skor |
| `PlaceStatus` | `PENDING`, `APPROVED`, `REJECTED` | `pending`, `approved`, `rejected` | Hanya `APPROVED` yang tampil publik |
| `AnswerValue` | `YES`, `PARTIAL`, `NO`, `UNKNOWN` | `yes`, `partial`, `no`, `unknown` | `YES=1`, `PARTIAL=0.5`, `NO=0`, `UNKNOWN` dikeluarkan |
| `ProfileCode` | `WHEELCHAIR`, `BLIND`, `DEAF`, `ELDERLY` | `wheelchair`, `blind`, `deaf`, `elderly` | Query `?profile=` default `wheelchair` |
| `PlaceSource` | `SEED`, `OSM`, `FIELD` | `seed`, `osm`, `field` | Membedakan data contoh, OSM, dan kontribusi lapangan |

Konversi antara enum Prisma (`UPPERCASE`) dan nilai API (`lowercase`) dilakukan pada satu utilitas/config bersama di `src/config/scoring.ts`.

### 2.2 Token Label Skor (Selaras dengan `docs/DESIGN.md` — Terverifikasi WCAG AA)

Semua pasangan warna telah diverifikasi kontras minimal WCAG AA dan ramah buta warna merah-hijau. Bentuk ikon + teks label wajib selalu mendampingi warna.

| Rentang Skor | `label_key` | `label` | `color` (Solid) | `tint` (Latar lembut) | `icon` | Bentuk visual (`DESIGN.md`) |
|---|---|---|---|---|---|---|
| `80–100` | `very_accessible` | Sangat aksesibel | `#0B7A62` | `#E3F3EE` | `circle-check` | Lingkaran + centang |
| `60–79` | `fairly_accessible` | Cukup aksesibel | `#6E6200` | `#F6F0C8` | `triangle-alert` | Segitiga + tanda seru |
| `40–59` | `limited` | Aksesibilitas terbatas | `#B33A08` | `#FCE6DA` | `diamond-minus` | Belah ketupat + garis |
| `0–39` | `hard_to_access` | Sulit diakses | `#7C2D6B` | `#F3E1EF` | `square-x` | Persegi + silang |
| `score === null` | `unavailable` | Data belum tersedia | `#455A64` | `#E8EEF0` | `circle-help` | Lingkaran putus-putus + tanda tanya |

**Aturan pembulatan tunggal (terkunci):** seluruh nilai skor dibulatkan ke bilangan bulat terdekat (`Math.round`) pada satu tempat (`roundScore` di `src/config/scoring.ts`) sebelum disimpan di `PlaceScore`, dikirim lewat API, ditampilkan di UI, dan dipetakan ke label. Dengan demikian angka tampilan tidak pernah bertentangan dengan labelnya dan tidak ada celah desimal antar rentang.

**Aturan `Data terbatas` (`data_limited: true`):**
- Berlaku apabila `completeness < 0.40` (kurang dari 40% dari 17 item aktif) **atau** `contributor_count < 2`.
- Jika `score !== null` dan `data_limited === true`, **`label_key` dan `label` tetap menampilkan kategori skornya**, sedangkan `data_limited: true` ditampilkan FE sebagai lencana tambahan bergaris putus dengan ikon jam pasir di samping `ScoreBadge` (sesuai `docs/DESIGN.md` §2.2).
- Jika belum ada kontribusi `APPROVED` atau semua jawaban `UNKNOWN`, maka `score = null`, `label_key = "unavailable"`, `label = "Data belum tersedia"`, `data_limited = true`.

### 2.3 Sumber Konstanta Tunggal (`src/config/scoring.ts`)

Seluruh angka scoring—17 kriteria `A1`–`F2` (bobot total = `100`), nilai jawaban, tabel multiplier kategori & override item `D1`/`B2`/`D3`, ambang label (`80`/`60`/`40`), ambang kualitas data (`0.40` & `2`), pemetaan label/warna/ikon, serta flag fitur lanjutan (`enableAdvancedContributorWeights: false`, `enableAgeDecay: false`)—wajib didefinisikan di **`src/config/scoring.ts`**.

---

## 3. Endpoint JSON Publik (Baca-Saja)

Diimplementasikan menggunakan Next.js Route Handlers di `src/app/api/**/route.ts`.

### 3.1 `GET /api/places`

Mengembalikan **hanya field yang dibutuhkan marker peta** (FR-11), dibaca dari `Place` (`status = APPROVED`) dan `PlaceScore`.

**Query parameters (opsional, divalidasi Zod di server):**
- `profile`: `wheelchair` (default) | `blind` | `deaf` | `elderly`
- `q`: string pencarian nama tempat (trim, case-insensitive, maks. 100 karakter)
- `category`: slug kategori tempat
- `min_score`: angka `0`–`100`
- `bbox`: `minLng,minLat,maxLng,maxLat` (tepat 4 angka valid: `-180 <= minLng <= maxLng <= 180`, `-90 <= minLat <= maxLat <= 90`)
- `limit`: integer `1`–`200` (default `100`)

**Response `200 OK`:**
```json
{
  "data": [
    {
      "id": "cm4abc1230000xyz",
      "name": "Tempat Contoh 1",
      "category": {
        "slug": "rumah-sakit",
        "name": "Rumah sakit dan puskesmas"
      },
      "lat": -6.3274,
      "lng": 108.3249,
      "score": 82.0,
      "label_key": "very_accessible",
      "label": "Sangat aksesibel",
      "color": "#0B7A62",
      "icon": "circle-check",
      "data_limited": false,
      "contributor_count": 4
    }
  ],
  "meta": {
    "profile": "wheelchair",
    "count": 1
  }
}
```

**Ketentuan:**
- Jika `PlaceScore` belum ada untuk lokasi tersebut, kembalikan `score: null`, `label_key: "unavailable"`, `label: "Data belum tersedia"`, `color: "#455A64"`, `icon: "circle-help"`, `data_limited: true`, `contributor_count: 0`. **Jangan mengarang skor.**
- Tidak boleh mengembalikan field sensitif (email pembuat, catatan privat, status non-approved).
- Data mock FE sebelum BE siap diletakkan di `public/mock/places.json` dengan bentuk identik dan nama fiktif ("Tempat Contoh N").

### 3.2 `GET /api/criteria`

Mengembalikan 17 kriteria aktif (A1–F2) dikelompokkan dalam 6 kategori (A–F) untuk membangun form checklist.

**Response `200 OK`:**
```json
{
  "categories": [
    {
      "code": "A",
      "name": "Akses masuk",
      "items": [
        {
          "id": "cm4crit_a1",
          "code": "A1",
          "label": "Jalur tanpa tangga atau ramp landai",
          "help_text": "Tersedia jalur masuk tanpa tangga atau ramp yang landai dan dapat dilewati kursi roda.",
          "base_weight": 10
        }
      ]
    }
  ],
  "answers": ["yes", "partial", "no", "unknown"]
}
```

Daftar kategori resmi (PRD §8):
- `A` — Akses masuk (`A1`–`A4`, total bobot `25`)
- `B` — Pergerakan dalam bangunan (`B1`–`B3`, total bobot `20`)
- `C` — Toilet (`C1`–`C3`, total bobot `20`)
- `D` — Navigasi dan informasi (`D1`–`D3`, total bobot `20`)
- `E` — Parkir dan drop-off (`E1`–`E2`, total bobot `10`)
- `F` — Layanan pendukung (`F1`–`F2`, total bobot `5`)
- **Total bobot dasar = 100 (17 item aktif).**

### 3.3 `GET /api/categories`

**Response `200 OK`:**
```json
{
  "data": [
    {
      "id": "cm4cat_1",
      "slug": "rumah-sakit",
      "name": "Rumah sakit dan puskesmas"
    }
  ]
}
```

---

## 4. Halaman Next.js & Bentuk Data Server Component

| Route | Halaman | Akses | Sumber data utama |
|---|---|---|---|
| `/` | Landing page interaktif + simulator 4 profil + preview peta | Publik | `profiles`, ringkasan fitur, tautan ke `/map?profile=` |
| `/map` | Peta interaktif layar penuh + daftar alternatif | Publik | `categories`, `profiles`, `GET /api/places` |
| `/places/[id]` | Detail fasilitas | Publik (non-APPROVED hanya admin/pembuat) | `getPlaceDetail(id, profile)` |
| `/places/new` | Pengajuan lokasi baru | `CONTRIBUTOR`, `ADMIN` | `categories` + `proposePlace` |
| `/places/[id]/contribute` | Form checklist 17 item | `CONTRIBUTOR`, `ADMIN` | `place`, `criteria`, `mySubmission` + `submitChecklist` |
| `/me/submissions` | Daftar kontribusi milik sendiri | `CONTRIBUTOR`, `ADMIN` | `getMySubmissions()` |
| `/admin` | Antrean moderasi (tab Kontribusi & Lokasi) | `ADMIN` | `getModerationQueue()` + aksi moderasi |
| `/login`, `/register` | Autentikasi | Publik | Auth.js Credentials + register action |
| `/dev/components` | Tinjauan sistem desain | Khusus `development` (`404` di produksi) | Komponen `src/components/ui/` |

> **Catatan performa peta MVP:** untuk 15–30 lokasi MVP, `GET /api/places` dibatasi lewat `limit` (default `100`, maks `200`) dan filter `bbox`. Klaster marker ditunda sebagai optimasi P1 bila jumlah lokasi melebihi 50.

### 4.1 Bentuk Data `getPlaceDetail(id, profile)` (`/places/[id]`)

```ts
export type PlaceDetailData = {
  place: {
    id: string;
    name: string;
    category: { slug: string; name: string };
    address: string | null;
    lat: number;
    lng: number;
    source: "seed" | "osm" | "field";
    status: "pending" | "approved" | "rejected";
  };
  profile: "wheelchair" | "blind" | "deaf" | "elderly";
  score: {
    total: number | null; // 0-100 (bilangan bulat Math.round) atau null
    label_key: "very_accessible" | "fairly_accessible" | "limited" | "hard_to_access" | "unavailable";
    label: string;
    color: string;
    tint: string;
    icon: string;
    data_limited: boolean;
    contributor_count: number;
    completeness: number; // 0..1 (mis. 0.88)
    last_updated: string | null; // ISO 8601 dari kontribusi APPROVED terakhir, atau null
  };
  all_scores: Array<{
    profile: "wheelchair" | "blind" | "deaf" | "elderly";
    profile_name: string;
    total: number | null;
    label_key: string;
    label: string;
    color: string;
    tint: string;
    icon: string;
  }>;
  category_scores: Array<{
    code: "A" | "B" | "C" | "D" | "E" | "F";
    name: string;
    score: number | null; // 0-100 (bilangan bulat) atau null jika belum ada item terjawab di kategori ini
    answered_count: number; // jumlah item terjawab pada kategori ini
    total_count: number; // jumlah total item aktif pada kategori ini
    label_key: string;
    label: string;
    color: string;
  }>;
  problem_items: Array<{
    code: string; // mis. "D1"
    category_code: "A" | "B" | "C" | "D" | "E" | "F";
    label: string;
    consensus_value: number; // < 1 (0..0.99)
    severity: "no" | "partial"; // consensus_value < 0.25 => "no", 0.25..0.99 => "partial"
  }>;
};
```

### 4.2 Bentuk Data `getModerationQueue()` (`/admin`)

Hanya dapat dipanggil setelah `requireRole("ADMIN")`. Urutan: terlama dulu (`createdAt ASC`).

```ts
export type ModerationQueueData = {
  stats: {
    places_approved: number;
    places_pending: number;
    submissions_pending: number;
  };
  submissions: Array<{
    id: string;
    status: "pending";
    notes: string | null;
    created_at: string;
    place: { id: string; name: string; category_name: string };
    user: { id: string; name: string };
    answers: Array<{
      criterion_code: string;
      criterion_label: string;
      value: "yes" | "partial" | "no" | "unknown";
      current_consensus: number | null; // nilai_item saat ini dari APPROVED, bila ada
    }>;
  }>;
  places: Array<{
    id: string;
    name: string;
    category_name: string;
    address: string | null;
    lat: number;
    lng: number;
    source: "seed" | "osm" | "field";
    status: "pending";
    created_at: string;
    created_by: { id: string; name: string } | null;
  }>;
};
```

---

## 5. Server Actions (Operasi Tulis Terkunci di `src/actions/`)

Semua mutasi form internal menggunakan **Server Actions** di `src/actions/` (tidak membuat Route Handler duplikat untuk mutasi yang sama).

### 5.1 Bentuk Return Standar (`ActionResult<T>`)

```ts
export type ActionErrorCode =
  | "UNAUTHORIZED"      // belum login (401)
  | "FORBIDDEN"         // role tidak diizinkan (403)
  | "NOT_FOUND"         // entitas tidak ditemukan (404)
  | "CONFLICT"          // status tidak valid / sudah superseded (409)
  | "VALIDATION_ERROR"  // gagal validasi Zod / bisnis (422)
  | "RATE_LIMITED"      // batas pengiriman terlampaui (429)
  | "INTERNAL_ERROR";   // error server tak terduga (500)

export type ActionResult<T = void> =
  | { ok: true; data: T; message: string }
  | {
      ok: false;
      error: {
        code: ActionErrorCode;
        message: string;
        fieldErrors?: Record<string, string[]>;
      };
    };
```

### 5.2 Daftar Tanda Tangan Server Actions

| Action | Role Wajib | Input (validasi Zod) | Output Sukses (`data`) | Aturan Bisnis & Error Utama |
|---|---|---|---|---|
| `registerUser(input)` | Publik | `{ name: 2..80, email, password: min 8 }` | `{ userId: string }` | Hash password dengan `bcryptjs`; default role `CONTRIBUTOR`; tolak email duplikat (`CONFLICT`). |
| `submitChecklist(input)` | `CONTRIBUTOR`, `ADMIN` | `{ placeId: string, answers: Record<string, "yes"\|"partial"\|"no"\|"unknown">, notes?: string (maks 1000) }` | `{ submissionId: string, status: "pending", supersededCount: number }` | Minimal 1 jawaban non-`unknown` (item lain boleh dikosongkan / `unknown`); semua kode kriteria harus dikenal; `Place` wajib `APPROVED`; dalam 1 transaksi Prisma ubah **hanya** submission `PENDING` sebelumnya milik `(userId, placeId)` menjadi `SUPERSEDED`, lalu buat baru `PENDING` (submission `APPROVED` lama tetap utuh hingga revisi baru disetujui admin — mencegah skor yatim). Rate limit: maks 10/jam/user. |
| `proposePlace(input)` | `CONTRIBUTOR`, `ADMIN` | `{ name: 1..150, categoryId: string, address?: string (maks 255), lat: -90..90, lng: -180..180 }` | `{ placeId: string, status: "pending" }` | `status = PENDING`, `source = FIELD`, `createdById` diambil dari session (abaikan input klien). Rate limit: maks 5/hari/user. |
| `approveSubmission(input)` | `ADMIN` | `{ submissionId: string }` | `{ submissionId: string, status: "approved", placeId: string }` | Tolak jika status `SUPERSEDED` (`CONFLICT`). Idempotent bila sudah `APPROVED`. Dalam 1 transaksi atomik: ubah submission `APPROVED` lama milik `(userId, placeId)` menjadi `SUPERSEDED` (FR-09), ubah submission target ke `APPROVED`, lalu jalankan `recalculatePlace(placeId, tx)`. |
| `rejectSubmission(input)` | `ADMIN` | `{ submissionId: string }` | `{ submissionId: string, status: "rejected", placeId: string }` | Tolak jika `SUPERSEDED` (`CONFLICT`). Idempotent bila sudah `REJECTED`. Ubah ke `REJECTED`; jika sebelumnya `APPROVED`, jalankan `recalculatePlace(placeId, tx)` dalam transaksi sama (jika sebelumnya `PENDING`, skor tidak berubah). |
| `approvePlace(input)` | `ADMIN` | `{ placeId: string }` | `{ placeId: string, status: "approved" }` | Idempotent bila sudah `APPROVED`. Ubah `Place.status` ke `APPROVED` tanpa membuat skor palsu (tampil "Data belum tersedia"). |
| `rejectPlace(input)` | `ADMIN` | `{ placeId: string }` | `{ placeId: string, status: "rejected" }` | Idempotent bila sudah `REJECTED`. Ubah `Place.status` ke `REJECTED` (bukan hard delete). |
| `createIssueReport(input)` | `CONTRIBUTOR`, `ADMIN` | `{ placeId, category, severity, title (5..120), description (10..800) }` | `{ issueId: string, status: "pending", placeId: string }` | `Place` wajib `APPROVED`; `status = PENDING`; `userId` dari session. Rate limit: maks 10/hari/user. |
| `approveIssueReport(input)` / `rejectIssueReport` / `resolveIssueReport` | `ADMIN` | `{ issueId: string }` | `{ issueId: string, status, placeId: string }` | Moderasi laporan hambatan (`PENDING -> APPROVED/REJECTED`, `APPROVED -> RESOLVED`). Hanya `APPROVED` yang tampil publik & dibacakan Mode Suara. |

### 5.3 Format Error Route Handler (`/api/*`)

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Periksa kembali parameter pencarian.",
    "details": {
      "bbox": ["Format bbox harus minLng,minLat,maxLng,maxLat."]
    }
  }
}
```

Status HTTP: `400` (sintaks/query tidak valid), `401` (belum login), `403` (akses ditolak), `404` (tidak ditemukan), `409` (konflik status), `422` (validasi gagal), `429` (rate limit), `500` (kesalahan server tanpa stack trace).

---

## 6. Aturan Bisnis Scoring (Terkunci untuk `ScoreService`)

### 6.1 Konsensus per Item

- Hanya `Submission` dengan `status = APPROVED` yang dihitung.
- Jawaban `UNKNOWN` dikeluarkan dari pembilang dan penyebut. Jika semua jawaban item `UNKNOWN`, item tidak memiliki data.
- **Bobot kontributor P0:** default `1.0` untuk semua kontributor.
  - Bobot lanjutan (`1.5` dengan foto terverifikasi, `2.0` kontributor tepercaya/admin) dan peluruhan umur (`× 0.5` untuk kontribusi > 12 bulan) didefinisikan di `src/config/scoring.ts` tetapi **nonaktif secara default lewat feature flag** pada MVP P0 (sesuai PRD §9).
- Rumus:
  ```text
  nilai_item = Σ(nilai_jawaban × bobot_kontributor) / Σ(bobot_kontributor)
  ```

### 6.2 Multiplier Kategori & Override Item Khusus (`D1`, `B2`, `D3`)

**Multiplier dasar per kategori (PRD §8):**

| Kategori | `WHEELCHAIR` | `BLIND` | `DEAF` | `ELDERLY` |
|---|---:|---:|---:|---:|
| `A` Akses masuk | `1.5` | `1.0` | `0.5` | `1.3` |
| `B` Pergerakan dalam bangunan | `1.5` | `1.0` | `0.5` | `1.3` |
| `C` Toilet | `1.5` | `0.7` | `0.3` | `1.3` |
| `D` Navigasi & informasi | `0.3` | `2.0` | `2.0` | `0.8` |
| `E` Parkir & drop-off | `1.3` | `0.5` | `0.3` | `1.0` |
| `F` Layanan pendukung | `1.0` | `1.5` | `1.5` | `1.0` |

**Aturan override item khusus (terkunci — MENGGANTI multiplier kategori, bukan dikalikan):**

| Item | `WHEELCHAIR` | `BLIND` | `DEAF` | `ELDERLY` | Alasan (PRD §8) |
|---|---:|---:|---:|---:|---|
| `B2` Tombol lift taktil/braille/suara | `0.3` | `2.0` | `0.3` | `0.3` | Bobot utama tunanetra; `0.3` untuk profil lain |
| `D1` Guiding block menerus | `0.3` | `2.0` | `0.3` | `0.3` | Bobot utama tunanetra; `0.3` untuk profil lain |
| `D3` Informasi visual untuk layanan | `0.3` | `0.3` | `2.0` | `0.3` | Bobot utama tuli; `0.3` untuk profil lain |

Seluruh 14 item lainnya memakai multiplier kategori dari tabel di atas. Tabel `CriterionProfileWeight` di database di-seed langsung dari matriks ini.

### 6.3 Rumus Skor Profil, Kategori, dan Kualitas Data

```text
Skor_p = (Σ(base_weight × multiplier_p × nilai_item) / Σ(base_weight × multiplier_p)) × 100
```

- Hanya item yang memiliki data (minimal 1 jawaban non-`UNKNOWN`) yang masuk pembilang dan penyebut.
- Pembulatan tunggal: bilangan bulat terdekat (`Math.round(raw)` → rentang label: `80–100` Sangat aksesibel, `60–79` Cukup aksesibel, `40–59` Aksesibilitas terbatas, `0–39` Sulit diakses).
- `completeness` = `jumlah_item_valid / 17` (rentang `0..1`), ditambah `answered_count / total_count` per kategori `A–F`.
- `contributor_count` = jumlah `userId` unik yang memiliki submission `APPROVED` dengan minimal 1 jawaban valid pada lokasi tersebut.
- `last_updated` = timestamp `updatedAt` terakhir dari submission `APPROVED` yang relevan.
- `data_limited` = `completeness < 0.40 || contributor_count < 2`.
- Jika tidak ada item valid, `score = null`, `completeness = 0`, `data_limited = true`.
- `problem_items`: semua item dengan `nilai_item < 1` (diurutkan dari `nilai_item` terendah, lalu `base_weight` terbesar).

**Unique constraints database (terkunci di `prisma/schema.prisma`):**
- `SubmissionAnswer`: `@@unique([submissionId, criterionId])`
- `PlaceScore`: `@@unique([placeId, profileId])`
- `CriterionProfileWeight`: `@@unique([criterionId, profileId])`
- `User.email`, `PlaceCategory.slug`, `Criterion.code`, `Profile.code`: `@unique`

### 6.4 Contoh Hitung Acuan Unit Test

Profil `WHEELCHAIR`: hanya `A1 = YES` (bobot `10`), `A2 = PARTIAL` (bobot `6`), `C1 = NO` (bobot `12`); item lain `UNKNOWN`. Multiplier kategori A & C untuk `WHEELCHAIR` = `1.5`.

```text
pembilang = 10×1.5×1 + 6×1.5×0.5 + 12×1.5×0 = 15 + 4.5 + 0 = 19.5
penyebut  = 10×1.5   + 6×1.5     + 12×1.5   = 15 + 9 + 18  = 42
skor      = Math.round((19.5 / 42) × 100) = Math.round(46.4285...) = 46
          -> label_key: "limited" ("Aksesibilitas terbatas")
completeness = 3 / 17 ≈ 0.1765 (< 0.40) -> data_limited: true
```

---

## 7. Matriks Izin per Peran

| Aksi | Pengunjung (Tamu) | `CONTRIBUTOR` | `ADMIN` |
|---|---|---|---|
| Lihat peta, detail `APPROVED`, `/api/places`, `/api/criteria`, `/api/categories` | Ya | Ya | Ya |
| Daftar & login | Ya | Ya | Ya |
| Ajukan lokasi baru (`proposePlace`) | Tidak | Ya | Ya |
| Kirim checklist (`submitChecklist`) & lihat `/me/submissions` | Tidak | Ya | Ya |
| Lihat antrean & moderasi (`/admin`, `approve*`, `reject*`) | Tidak | Tidak | Ya |

---

## 8. Riwayat Perubahan Kontrak

| Tanggal | Perubahan | Status |
|---|---|---|
| 2026-12-18 | Kontrak awal Next.js + Prisma dibuat, fitur sensori ditunda dari MVP | Draft |
| 2026-12-18 | Penyelarasan kontrak final Hari 1: palet & ikon WCAG AA dari `docs/DESIGN.md`, ID CUID, Auth.js v5 + `bcryptjs`, enum `PlaceStatus.REJECTED` & `PlaceSource (SEED/OSM/FIELD)`, tanda tangan Server Actions, dan aturan override multiplier `B2`/`D1`/`D3` dikunci. | Disepakati (INT) |
| 2026-12-18 | Pemisahan route halaman utama: `/` sebagai landing page interaktif publik dan `/map` (mendukung `?profile=`) sebagai peta interaktif layar penuh. | Disepakati |
| 2026-12-18 | Perbaikan hasil audit dokumen: FR-09 supersede hanya menimpa `PENDING` saat submit dan menimpa `APPROVED` lama saat `approveSubmission` (anti skor yatim), pembulatan tunggal bilangan bulat (`Math.round`), `answered_count/total_count` per kategori, idempotensi moderasi eksplisit, unique constraints, dan status `/dev/components` (dev-only). | Disepakati |
| 2026-12-18 | Penambahan fitur P1 `IssueReport` (Laporan Hambatan & Fasilitas Rusak): schema + migrasi `IssueReport`, `createIssueReport` & moderasi admin (`approve`/`reject`/`resolve`), tampilan `Peringatan hambatan aktif` di `/places/[id]`, dan pembacaan otomatis oleh Mode Suara. | Disepakati |
