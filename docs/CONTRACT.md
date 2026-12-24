# AksesKu — Kontrak Data (Backend & Frontend)

Dokumen ini adalah sumber kebenaran bentuk data, enum, endpoint JSON, Server Actions, aturan bisnis scoring, dan izin peran antara Backend (BE) dan Frontend (FE).

**Aturan perubahan:** ubah kontrak terlebih dahulu melalui PR kecil berlabel `kontrak`, ditinjau BE dan FE, baru implementasikan di kode. Jangan mengubah bentuk data secara sepihak.

> **Cakupan aktif:** MVP P0 (Next.js App Router, TypeScript, Prisma, PostgreSQL, Zod, Auth.js v5 + `bcryptjs`, Leaflet + OSM). Fitur P1 (`SubmissionPhoto`, `IssueReport`) dan P2 (sensori, rute, ekspor) ditunda dan tidak diimplementasikan sebelum alur P0 end-to-end stabil.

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
| `PlaceSource` | `SEED`, `OSM`, `FIELD` | `seed`, `osm`, `field` | Membedakan data demo fiktif (`SEED`), impor OSM (`OSM`), dan kontribusi/impor lapangan (`FIELD`). Baris demo tidak boleh dianggap fasilitas terverifikasi |

Konversi antara enum Prisma (`UPPERCASE`) dan nilai API (`lowercase`) dilakukan pada satu utilitas/config bersama di `src/config/scoring.ts`.

### 2.2 Token Label Skor (Selaras dengan `docs/DESIGN.md` — Terverifikasi WCAG AA)

Semua pasangan warna telah diverifikasi kontras minimal WCAG AA dan ramah buta warna merah-hijau. Bentuk ikon + teks label wajib selalu mendampingi warna.

| Rentang Skor | `label_key` | `label` | `color` (Solid) | `tint` (Latar lembut) | `icon` | Bentuk visual (`DESIGN.md`) |
|---|---|---|---|---|---|---|
| `80–100` | `very_accessible` | Sangat aksesibel | `#0B7A62` | `#E3F3EE` | `circle-check` | Lingkaran + centang |
| `60–79.99` | `fairly_accessible` | Cukup aksesibel | `#6E6200` | `#F6F0C8` | `triangle-alert` | Segitiga + tanda seru |
| `40–59.99` | `limited` | Aksesibilitas terbatas | `#B33A08` | `#FCE6DA` | `diamond-minus` | Belah ketupat + garis |
| `0–39.99` | `hard_to_access` | Sulit diakses | `#7C2D6B` | `#F3E1EF` | `square-x` | Persegi + silang |
| `score === null` | `unavailable` | Data belum tersedia | `#455A64` | `#E8EEF0` | `circle-help` | Lingkaran putus-putus + tanda tanya |

**Aturan `Data terbatas` (`data_limited: true`):**
- Berlaku apabila `completeness < 0.40` (kurang dari 40% dari 17 item aktif) **atau** `contributor_count < 2`.
- Jika `score !== null` dan `data_limited === true`, **`label_key` dan `label` tetap menampilkan kategori skornya**, sedangkan `data_limited: true` ditampilkan FE sebagai lencana tambahan bergaris putus dengan ikon jam pasir di samping `ScoreBadge` (sesuai `docs/DESIGN.md` §2.2).
- Jika belum ada kontribusi `APPROVED` atau semua jawaban `UNKNOWN`, maka `score = null`, `label_key = "unavailable"`, `label = "Data belum tersedia"`, `data_limited = true`.
- Seluruh skor total, skor kategori, dan `problem_items[].consensus_value` dibulatkan ke 2 desimal (`Math.round(x * 100) / 100`); ambang label dan severity dihitung dari nilai yang sudah dibulatkan tersebut.

### 2.3 Sumber Konstanta Tunggal (`src/config/scoring.ts`)

Seluruh angka scoring—17 kriteria `A1`–`F2` (bobot total = `100`), nilai jawaban, tabel multiplier kategori & override item `D1`/`B2`/`D3`, ambang label (`80`/`60`/`40`), ambang kualitas data (`0.40` & `2`), pemetaan label/warna/ikon, serta flag fitur lanjutan (`enableAdvancedContributorWeights: false`, `enableAgeDecay: false`)—wajib didefinisikan di **`src/config/scoring.ts`**.

---

## 3. Endpoint JSON Publik (Baca-Saja)

Diimplementasikan menggunakan Next.js Route Handlers di `src/app/api/**/route.ts`.

### 3.1 `GET /api/places`

Mengembalikan item peta (`data`), halaman daftar tempat (`list`), dan metadata (`meta`), dibaca dari `Place` (`status = APPROVED`) dan `PlaceScore`. Respons tetap memuat field marker yang dibutuhkan peta (FR-11), ditambah item cluster untuk cakupan nasional.

**Query parameters (opsional, divalidasi Zod di server):**
- `profile`: `wheelchair` (default) | `blind` | `deaf` | `elderly`
- `q`: string pencarian nama tempat (trim, case-insensitive, maks. 100 karakter). **Pencarian bersifat nasional: `bbox` viewport diabaikan** untuk `data`, `list`, `total`, dan `meta`.
- `category`: slug kategori tempat
- `min_score`: angka `0`–`100`
- `bbox`: `minLng,minLat,maxLng,maxLat` (tepat 4 angka valid: `-180 <= minLng <= maxLng <= 180`, `-90 <= minLat <= maxLat <= 90`)
- `zoom`: bilangan bulat `0`–`19` (level zoom peta)
- `limit`: bilangan bulat `1`–`500` (default `100`) — batas item peta (`data`) yang dikirim
- `page`: bilangan bulat `1`–`100000` (default `1`) — halaman daftar
- `pageSize`: bilangan bulat `1`–`100` (default `20`) — ukuran halaman daftar

**Mode peta:**
- **Cluster (`mode: "clusters"`):** aktif bila ada `bbox` dan `zoom <= 11`, tanpa `q`/`min_score`. Server mengelompokkan tempat per sel grid `step = 360 / 2^(zoom+1)` derajat (`FLOOR(longitude/step)`, `FLOOR(latitude/step)`), diurutkan `count DESC, gx ASC, gy ASC`, dibatasi `limit`. Sel berisi ≥2 tempat dikirim sebagai `{ kind: "cluster", id: "cluster:<gx>:<gy>", lat, lng, count }`. Sel berisi tepat 1 tempat dikirim sebagai marker individual biasa (bukan cluster "1").
- **Marker individual (`mode: "markers"`):** bila `zoom >= 12`, atau `q`/`min_score` diisi, atau `bbox`/`zoom` tidak dikirim. `data` berisi `PlaceMarker` dibatasi `limit`; `meta.truncated = true` bila `limit` memotong hasil (`total > data.length`).
- **Pencarian (`mode: "search"`):** marker individual dengan `q` aktif; `bbox` diabaikan. `meta.truncated` berlaku sama seperti mode marker.
- `list` selalu berisi `PlaceMarker` untuk halaman `page`/`pageSize` dari hasil filter (di dalam `bbox` untuk mode non-cari; nasional untuk `q`), diurutkan `name ASC, id ASC`.
- `meta.hasMore = page * pageSize < total`; `meta.count = data.length`; `meta.total` = jumlah total hasil filter; `meta.clusterMaxZoom = 11`.

**Response `200 OK`** (contoh ringkas; array dipersingkat):
```json
{
  "data": [
    {
      "kind": "cluster",
      "id": "cluster:151:-9",
      "lat": -6.2,
      "lng": 106.8,
      "count": 150
    },
    {
      "id": "cm4abc1230000xyz",
      "name": "Tempat Contoh 1",
      "category": {
        "slug": "rumah-sakit",
        "name": "Rumah sakit dan puskesmas"
      },
      "lat": -6.3274,
      "lng": 108.3249,
      "score": null,
      "label_key": "unavailable",
      "label": "Data belum tersedia",
      "color": "#455A64",
      "icon": "circle-help",
      "data_limited": true,
      "contributor_count": 0
    }
  ],
  "list": [
    {
      "id": "cm4abc1230000xyz",
      "name": "Tempat Contoh 1",
      "category": { "slug": "rumah-sakit", "name": "Rumah sakit dan puskesmas" },
      "lat": -6.3274,
      "lng": 108.3249,
      "score": null,
      "label_key": "unavailable",
      "label": "Data belum tersedia",
      "color": "#455A64",
      "icon": "circle-help",
      "data_limited": true,
      "contributor_count": 0
    }
  ],
  "meta": {
    "profile": "wheelchair",
    "count": 26,
    "total": 175489,
    "page": 1,
    "pageSize": 20,
    "hasMore": true,
    "mode": "clusters",
    "truncated": false,
    "clusterMaxZoom": 11
  }
}
```

**Ketentuan:**
- Jika `PlaceScore` belum ada untuk lokasi tersebut, kembalikan `score: null`, `label_key: "unavailable"`, `label: "Data belum tersedia"`, `color: "#455A64"`, `icon: "circle-help"`, `data_limited: true`, `contributor_count: 0`. **Jangan mengarang skor.**
- Tidak boleh mengembalikan field sensitif (email pembuat, catatan privat, status non-approved).
- `public/mock/places.json` hanya dipakai simulator landing sebagai data fiktif berlabel jelas "Data contoh (simulasi)"; file ini **bukan** fallback `/api/places` dan tidak pernah dicampur dengan `Place` di database.
- Error validasi query → `400` dengan `{ error: { code: "VALIDATION_ERROR", message, details } }`.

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
| `/` | Landing page interaktif + simulator 4 profil + preview peta | Publik | `profiles`, kategori aktif (slug nyata), data simulasi terpisah, tautan ke `/map?profile=&category=` |
| `/map` | Peta interaktif layar penuh + daftar alternatif + filter profil/kategori (query `?profile=&category=`) | Publik | `categories`, `profiles`, `GET /api/places` |
| `/route` | Perencana Rute Inklusif Multi-Titik & Deteksi *Chain-of-Barriers* (query `?profile=&add=`) | Publik | `POST /api/route-plan`, OSRM Foot Routing + `IssueReport` aktif |
| `/places/[id]` | Detail fasilitas + Temporary Alert + Simulator Dampak & Ekspor PDF | Publik (non-APPROVED hanya admin/pembuat) | `getPlaceDetail(id, profile)` |
| `/places/new` | Pengajuan lokasi baru | `CONTRIBUTOR`, `ADMIN` | `categories` + `proposePlace` |
| `/places/[id]/contribute` | Form checklist 17 item + AI Auto-Audit foto (Gemini Vision) | `CONTRIBUTOR`, `ADMIN` | `place`, `criteria`, `POST /api/ai/audit-photo` + `submitChecklist` |
| `/me/submissions` | Daftar kontribusi, pengajuan lokasi, & laporan hambatan milik sendiri | `CONTRIBUTOR`, `ADMIN` | `getMySubmissions()` |
| `/admin` | Antrean moderasi (tab Kontribusi + AI Flag, Lokasi, & Hambatan) | `ADMIN` | `getModerationQueue()` + aksi moderasi |
| `/login`, `/register` | Autentikasi | Publik | Auth.js Credentials + register action |

### 4.1 Bentuk Data `getPlaceDetail(id, profile)` (`/places/[id]`)

```ts
export type CategoryScoreDto = {
  code: "A" | "B" | "C" | "D" | "E" | "F";
  name: string;
  score: number | null; // 0-100, dibulatkan 2 desimal, atau null
  answered_count: number;
  total_count: number;
  label_key: "very_accessible" | "fairly_accessible" | "limited" | "hard_to_access" | "unavailable";
  label: string;
  color: string;
};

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
    total: number | null; // 0-100, dibulatkan 2 desimal, atau null
    label_key: "very_accessible" | "fairly_accessible" | "limited" | "hard_to_access" | "unavailable";
    label: string;
    color: string;
    tint: string;
    icon: string;
    data_limited: boolean;
    contributor_count: number;
    completeness: number; // 0..1, rasio item terjawab / 17 (tidak dibulatkan di DTO)
    last_updated: string | null; // ISO 8601 atau null
  };
  all_scores: Array<{
    profile: "wheelchair" | "blind" | "deaf" | "elderly";
    profile_name: string;
    total: number | null; // 0-100, dibulatkan 2 desimal
    label_key: string;
    label: string;
    color: string;
    tint: string;
    icon: string;
  }>;
  category_scores: CategoryScoreDto[]; // kategori A-F untuk profil aktif
  category_scores_by_profile: Record<
    "wheelchair" | "blind" | "deaf" | "elderly",
    CategoryScoreDto[]
  >;
  problem_items: Array<{
    code: string; // mis. "D1"
    category_code: "A" | "B" | "C" | "D" | "E" | "F";
    label: string;
    consensus_value: number; // < 1, dibulatkan 2 desimal (0..0.99)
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
| `registerUser(input)` | Publik | `{ name: trimmed 2..80, email: trimmed/lowercase email maks 160, password: 8..128 karakter DAN ≤ 72 byte UTF-8 }` | `{ userId: string }` | Hash password dengan `bcryptjs`; default role `CONTRIBUTOR`, `trustLevel = 1`; email duplikat → `CONFLICT`; race email sama yang memicu `P2002` juga dipetakan ke `CONFLICT` di action. |
| `submitChecklist(input)` | `CONTRIBUTOR`, `ADMIN` | `{ placeId: string, answers: Record<string, "yes"\|"partial"\|"no"\|"unknown">, notes?: string (trim, maks 1000, kosong → null) }` | `{ submissionId: string, status: "pending", supersededCount: number }` | Minimal 1 jawaban non-`unknown`; semua kode kriteria dikenal dan aktif di DB; `Place` wajib ada dan `APPROVED` (dicek ulang di dalam transaksi). Satu transaksi Prisma mengunci baris `Place` (`SELECT ... FOR UPDATE`), ubah submission aktif (`PENDING`/`APPROVED`) sebelumnya milik user & place sama menjadi `SUPERSEDED`, buat `PENDING` baru, dan bila ada yang digantikan langsung `recalculatePlace` dalam transaksi sama. Partial unique index `(userId, placeId)` untuk status aktif adalah pengaman terakhir. Rate limit: maks 10/jam/user. |
| `proposePlace(input)` | `CONTRIBUTOR`, `ADMIN` | `{ name: trimmed 1..150, categoryId: string (kategori aktif), address?: string (trim, maks 255, kosong → null), lat: -90..90, lng: -180..180 }` | `{ placeId: string, status: "pending" }` | `status = PENDING`, `source = FIELD`, `createdById` diambil dari session (abaikan input klien). Kategori tidak aktif/tidak ada → `VALIDATION_ERROR`. Rate limit: maks 5/hari/user. |
| `approveSubmission(input)` | `ADMIN` | `{ submissionId: string (trim, non-kosong) }` | `{ submissionId: string, status: "approved", placeId: string }` | Dalam transaksi: kunci baris `Place`, baca ulang submission. `SUPERSEDED` → `CONFLICT`; sudah `APPROVED` → sukses idempoten tanpa hitung ulang; `PENDING`/`REJECTED` → jadikan `APPROVED`, supersede submission `APPROVED` lain milik user+place sama, lalu `recalculatePlace(placeId)` dalam transaksi. Tidak ada → `NOT_FOUND`. |
| `rejectSubmission(input)` | `ADMIN` | `{ submissionId: string (trim, non-kosong) }` | `{ submissionId: string, status: "rejected", placeId: string }` | Dalam transaksi: kunci baris `Place`, baca ulang submission. `SUPERSEDED` → `CONFLICT`; sudah `REJECTED` → sukses idempoten; `PENDING`/`APPROVED` → jadikan `REJECTED`; hanya bila sebelumnya `APPROVED` jalankan `recalculatePlace(placeId)` dalam transaksi. Tidak ada → `NOT_FOUND`. |
| `approvePlace(input)` | `ADMIN` | `{ placeId: string (trim, non-kosong) }` | `{ placeId: string, status: "approved" }` | Update bersyarat (`where id = placeId AND status != APPROVED`); transisi berhasil atau sukses idempoten bila sudah `APPROVED`; tidak ada → `NOT_FOUND`. Tidak membuat `PlaceScore`/skor palsu (tampil "Data belum tersedia"). |
| `rejectPlace(input)` | `ADMIN` | `{ placeId: string (trim, non-kosong) }` | `{ placeId: string, status: "rejected" }` | Update bersyarat (`where id = placeId AND status != REJECTED`); transisi berhasil atau sukses idempoten bila sudah `REJECTED`; tidak ada → `NOT_FOUND`. Tidak mengubah `PlaceScore`. |

Semua action mutasi (`submitChecklist`, `approveSubmission`, `rejectSubmission`, `approvePlace`, `rejectPlace`) melakukan `revalidatePath` untuk path terdampak setelah sukses: `/admin`, `/map`, `/me/submissions`, dan `/places/<placeId>` (checklist juga `/me/submissions`). Revisi checklist mengembalikan pesan sukses bahwa penilaian lama sudah digantikan dan tidak dihitung dalam skor. Indeks unik parsial FR-09: `CREATE UNIQUE INDEX "Submission_userId_placeId_active_key" ON "Submission"("userId", "placeId") WHERE "status" IN ('PENDING', 'APPROVED')` (migrasi `20261221050000_submission_active_unique`).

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
| `B` Pergerakan | `1.5` | `1.0` | `0.5` | `1.3` |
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
- Pembulatan: skor total dan skor kategori dibulatkan ke 2 desimal (`roundScore(x) = Math.round(x * 100) / 100`); `problem_items[].consensus_value` juga 2 desimal. Ambang label (`>= 80` Sangat aksesibel, `>= 60` Cukup aksesibel, `>= 40` Aksesibilitas terbatas, `< 40` Sulit diakses) dihitung dari nilai 2 desimal tersebut; `severity` dihitung dari consensus 2 desimal (`< 0.25` → `no`).
- UI menampilkan angka bulat lewat `toDisplayScore(score)`: setelah pembulatan 2 desimal, ambil `Math.floor` dan clamp `0..100`. Dengan begitu skor 79,99 tampil "79" bersama label "Cukup aksesibel", bukan "80" yang bertentangan dengan ambang label.
- `completeness` = `jumlah_item_valid / 17` (rentang `0..1`, nilai rasio tidak dibulatkan di DTO; UI boleh memformat persen).
- `contributor_count` = jumlah `userId` unik yang memiliki submission `APPROVED` pada lokasi tersebut.
- `data_limited` = `completeness < 0.40 || contributor_count < 2`.
- Jika tidak ada item valid, `score = null`, `completeness = 0`, `data_limited = true`.
- `problem_items`: semua item dengan `nilai_item < 1` (diurutkan dari `nilai_item` terendah, lalu `base_weight` terbesar).

### 6.4 Contoh Hitung Acuan Unit Test

Profil `WHEELCHAIR`: hanya `A1 = YES` (bobot `10`), `A2 = PARTIAL` (bobot `6`), `C1 = NO` (bobot `12`); item lain `UNKNOWN`. Multiplier kategori A & C untuk `WHEELCHAIR` = `1.5`.

```text
pembilang = 10×1.5×1 + 6×1.5×0.5 + 12×1.5×0 = 15 + 4.5 + 0 = 19.5
penyebut  = 10×1.5   + 6×1.5     + 12×1.5   = 15 + 9 + 18  = 42
skor      = (19.5 / 42) × 100 = 46.43 -> label_key: "limited" ("Aksesibilitas terbatas")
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
| 2026-12-21 | Penyelarasan H7/H8: DTO detail (`CategoryScoreDto`, `category_scores_by_profile`, `tint`/`icon`), presisi skor 2 desimal + `toDisplayScore`, validasi password 8–128 karakter/≤72 byte + pemetaan `P2002`, FR-09 `supersededCount` + row lock + partial unique index, outcome moderasi bersyarat/idempoten, dan pemisahan data simulasi landing dari API/database. | Diterapkan |
| 2026-12-24 | Penambahan fitur lanjutan + pemulihan Mode Suara: (1) AI Auto-Audit & Verifikasi Bukti (`POST /api/ai/audit-photo`, metadata `aiAuditSummary/aiMatchScore/aiMismatchFlags` untuk moderasi lapis pertama `/admin`); (2) Smart Accessibility Route (`/route`, `POST /api/route-plan`) & Temporary Alert `IssueReport` (`24–72 jam` dengan penyesuaian skor real-time); (3) Simulator Dampak Perbaikan & Ekspor Laporan Advokasi PDF di `/places/[id]`. | Diterapkan |
