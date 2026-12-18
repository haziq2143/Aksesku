/**
 * Sumber konstanta tunggal AksesKu (docs/CONTRACT.md §2.3 & §6, docs/PRD.md §8–9, docs/DESIGN.md §2.2).
 * Dilarang menduplikasi bobot, multiplier, ambang label, atau warna skor di file lain.
 */

export type ProfileCode = "WHEELCHAIR" | "BLIND" | "DEAF" | "ELDERLY";
export type ProfileApiCode = "wheelchair" | "blind" | "deaf" | "elderly";
export type AnswerValue = "YES" | "PARTIAL" | "NO" | "UNKNOWN";
export type AnswerApiValue = "yes" | "partial" | "no" | "unknown";
export type CategoryCode = "A" | "B" | "C" | "D" | "E" | "F";

export type ScoreLabelKey =
  | "very_accessible"
  | "fairly_accessible"
  | "limited"
  | "hard_to_access"
  | "unavailable";

export type ScoreLabelToken = {
  label_key: ScoreLabelKey;
  label: string;
  color: string;
  tint: string;
  icon:
    | "circle-check"
    | "triangle-alert"
    | "diamond-minus"
    | "square-x"
    | "circle-help";
};

export type ProfileDefinition = {
  code: ProfileCode;
  apiCode: ProfileApiCode;
  name: string;
  sortOrder: number;
};

export type CriterionCategoryDefinition = {
  code: CategoryCode;
  name: string;
};

export type CriterionDefinition = {
  code: string;
  categoryCode: CategoryCode;
  categoryName: string;
  label: string;
  baseWeight: number;
  helpText: string;
  sortOrder: number;
};

export type InitialCategoryDefinition = {
  slug: string;
  name: string;
};

// ============================================================================
// 1. Profil Kebutuhan (4 Profil MVP)
// ============================================================================

export const PROFILES: readonly ProfileDefinition[] = [
  { code: "WHEELCHAIR", apiCode: "wheelchair", name: "Kursi roda", sortOrder: 1 },
  { code: "BLIND", apiCode: "blind", name: "Tunanetra", sortOrder: 2 },
  { code: "DEAF", apiCode: "deaf", name: "Tuli", sortOrder: 3 },
  { code: "ELDERLY", apiCode: "elderly", name: "Lansia", sortOrder: 4 },
] as const;

export const DEFAULT_PROFILE_API: ProfileApiCode = "wheelchair";

export const PROFILE_API_TO_CODE: Record<ProfileApiCode, ProfileCode> = {
  wheelchair: "WHEELCHAIR",
  blind: "BLIND",
  deaf: "DEAF",
  elderly: "ELDERLY",
};

export const PROFILE_CODE_TO_API: Record<ProfileCode, ProfileApiCode> = {
  WHEELCHAIR: "wheelchair",
  BLIND: "blind",
  DEAF: "deaf",
  ELDERLY: "elderly",
};

// ============================================================================
// 2. Kategori & 17 Kriteria Checklist A1–F2 (Total Bobot Dasar = 100)
// ============================================================================

export const CRITERION_CATEGORIES: readonly CriterionCategoryDefinition[] = [
  { code: "A", name: "Akses masuk" },
  { code: "B", name: "Pergerakan dalam bangunan" },
  { code: "C", name: "Toilet" },
  { code: "D", name: "Navigasi dan informasi" },
  { code: "E", name: "Parkir dan drop-off" },
  { code: "F", name: "Layanan pendukung" },
] as const;

export const CRITERIA: readonly CriterionDefinition[] = [
  // Kategori A — Akses masuk (total 25)
  {
    code: "A1",
    categoryCode: "A",
    categoryName: "Akses masuk",
    label: "Jalur tanpa tangga atau ramp landai",
    baseWeight: 10,
    helpText:
      "Ya: jalur masuk tanpa tangga atau ramp landai aman dilalui kursi roda. Sebagian: ada ramp tetapi agak curam/hanya di pintu samping. Tidak: hanya ada tangga.",
    sortOrder: 1,
  },
  {
    code: "A2",
    categoryCode: "A",
    categoryName: "Akses masuk",
    label: "Lebar pintu utama memadai",
    baseWeight: 6,
    helpText:
      "Pintu masuk utama cukup lapang untuk dilewati kursi roda atau alat bantu jalan tanpa terhambat.",
    sortOrder: 2,
  },
  {
    code: "A3",
    categoryCode: "A",
    categoryName: "Akses masuk",
    label: "Permukaan jalur rata dan tidak licin",
    baseWeight: 5,
    helpText:
      "Lantai jalur masuk rata, tidak berlubang, dan tidak licin saat kering maupun lembap.",
    sortOrder: 3,
  },
  {
    code: "A4",
    categoryCode: "A",
    categoryName: "Akses masuk",
    label: "Pintu mudah dibuka",
    baseWeight: 4,
    helpText:
      "Pintu otomatis, terbuka penuh, atau ringan dibuka dengan gagang yang mudah digenggam.",
    sortOrder: 4,
  },

  // Kategori B — Pergerakan dalam bangunan (total 20)
  {
    code: "B1",
    categoryCode: "B",
    categoryName: "Pergerakan dalam bangunan",
    label: "Lift atau layanan di lantai dasar",
    baseWeight: 10,
    helpText:
      "Ya: semua layanan utama di lantai dasar ATAU tersedia lift berfungsi ke lantai layanan. Sebagian: sebagian layanan di lantai atas tanpa lift/lift sering rusak. Tidak: layanan utama bertingkat tanpa lift.",
    sortOrder: 5,
  },
  {
    code: "B2",
    categoryCode: "B",
    categoryName: "Pergerakan dalam bangunan",
    label: "Tombol lift taktil/braille atau pengumuman suara",
    baseWeight: 4,
    helpText:
      "Tombol lift memiliki huruf timbul/braille atau terdapat pengumuman suara lantai (pilih 'Tidak tahu' jika gedung satu lantai tanpa lift).",
    sortOrder: 6,
  },
  {
    code: "B3",
    categoryCode: "B",
    categoryName: "Pergerakan dalam bangunan",
    label: "Koridor lebar dan bebas hambatan",
    baseWeight: 6,
    helpText:
      "Lorong dalam bangunan cukup lega dan tidak terhalang barang, meja, atau tiang di tengah jalur.",
    sortOrder: 7,
  },

  // Kategori C — Toilet (total 20)
  {
    code: "C1",
    categoryCode: "C",
    categoryName: "Toilet",
    label: "Toilet aksesibel",
    baseWeight: 12,
    helpText:
      "Ya: tersedia toilet aksesibel khusus (kloset duduk, tanpa tangga, siap dipakai). Sebagian: tersedia tetapi terkunci/dipakai gudang/kurang terawat. Tidak: tidak ada toilet aksesibel.",
    sortOrder: 8,
  },
  {
    code: "C2",
    categoryCode: "C",
    categoryName: "Toilet",
    label: "Ruang putar kursi roda",
    baseWeight: 4,
    helpText:
      "Ruang di dalam toilet cukup lega agar pengguna kursi roda dapat masuk, menutup pintu, dan berputar.",
    sortOrder: 9,
  },
  {
    code: "C3",
    categoryCode: "C",
    categoryName: "Toilet",
    label: "Pegangan/handrail",
    baseWeight: 4,
    helpText:
      "Tersedia pegangan tangan kokoh di sekitar kloset untuk membantu keseimbangan.",
    sortOrder: 10,
  },

  // Kategori D — Navigasi dan informasi (total 20)
  {
    code: "D1",
    categoryCode: "D",
    categoryName: "Navigasi dan informasi",
    label: "Guiding block menerus",
    baseWeight: 8,
    helpText:
      "Ya: ubin pemandu (guiding block) menyambung dari area luar ke pintu/resepsionis tanpa terhalang. Sebagian: ada tetapi terputus atau terhalang pot/parkir. Tidak: tidak ada guiding block.",
    sortOrder: 11,
  },
  {
    code: "D2",
    categoryCode: "D",
    categoryName: "Navigasi dan informasi",
    label: "Penanda jelas, kontras, atau braille",
    baseWeight: 6,
    helpText:
      "Papan penunjuk arah dan nama ruang mudah dibaca, berkontras tinggi, atau dilengkapi huruf timbul/braille.",
    sortOrder: 12,
  },
  {
    code: "D3",
    categoryCode: "D",
    categoryName: "Navigasi dan informasi",
    label: "Informasi visual untuk layanan",
    baseWeight: 6,
    helpText:
      "Ya: antrean dan informasi layanan tampil jelas di layar/papan visual. Sebagian: hanya sebagian loket atau papan statis tanpa info antrean. Tidak: informasi layanan hanya lewat pengeras suara.",
    sortOrder: 13,
  },

  // Kategori E — Parkir dan drop-off (total 10)
  {
    code: "E1",
    categoryCode: "E",
    categoryName: "Parkir dan drop-off",
    label: "Parkir khusus disabilitas",
    baseWeight: 6,
    helpText:
      "Tersedia slot parkir bertanda khusus disabilitas atau zona drop-off yang lapang dekat pintu masuk.",
    sortOrder: 14,
  },
  {
    code: "E2",
    categoryCode: "E",
    categoryName: "Parkir dan drop-off",
    label: "Jalur parkir ke pintu aman dan landai",
    baseWeight: 4,
    helpText:
      "Jalur pejalan kaki dari area parkir/drop-off menuju pintu masuk aman, rata, dan tanpa halangan curam.",
    sortOrder: 15,
  },

  // Kategori F — Layanan pendukung (total 5)
  {
    code: "F1",
    categoryCode: "F",
    categoryName: "Layanan pendukung",
    label: "Petugas siap membantu",
    baseWeight: 3,
    helpText:
      "Ya: ada petugas/resepsionis berjaga di pintu masuk atau meja depan yang mudah ditemui. Sebagian: petugas ada tetapi tidak selalu berjaga di area depan. Tidak: tidak ada petugas yang bisa diminta bantuan.",
    sortOrder: 16,
  },
  {
    code: "F2",
    categoryCode: "F",
    categoryName: "Layanan pendukung",
    label: "Kursi roda pinjaman atau kursi tunggu",
    baseWeight: 2,
    helpText:
      "Tersedia kursi tunggu yang nyaman bagi lansia/pendamping atau layanan kursi roda pinjaman di lokasi.",
    sortOrder: 17,
  },
] as const;

export const TOTAL_BASE_WEIGHT = 100;
export const ACTIVE_CRITERIA_COUNT = CRITERIA.length;

// ============================================================================
// 3. Nilai Jawaban Checklist
// ============================================================================

export const ANSWER_API_VALUES: readonly AnswerApiValue[] = [
  "yes",
  "partial",
  "no",
  "unknown",
] as const;

export const ANSWER_SCORES: Record<AnswerValue, number | null> = {
  YES: 1,
  PARTIAL: 0.5,
  NO: 0,
  UNKNOWN: null,
};

// ============================================================================
// 4. Multiplier Profil (Kategori & Override Khusus B2, D1, D3)
// ============================================================================

export const CATEGORY_MULTIPLIERS: Record<
  CategoryCode,
  Record<ProfileCode, number>
> = {
  A: { WHEELCHAIR: 1.5, BLIND: 1.0, DEAF: 0.5, ELDERLY: 1.3 },
  B: { WHEELCHAIR: 1.5, BLIND: 1.0, DEAF: 0.5, ELDERLY: 1.3 },
  C: { WHEELCHAIR: 1.5, BLIND: 0.7, DEAF: 0.3, ELDERLY: 1.3 },
  D: { WHEELCHAIR: 0.3, BLIND: 2.0, DEAF: 2.0, ELDERLY: 0.8 },
  E: { WHEELCHAIR: 1.3, BLIND: 0.5, DEAF: 0.3, ELDERLY: 1.0 },
  F: { WHEELCHAIR: 1.0, BLIND: 1.5, DEAF: 1.5, ELDERLY: 1.0 },
};

/**
 * Override menggantikan (replace) multiplier kategori (docs/CONTRACT.md §6.2):
 * - B2 & D1: bobot utama (2.0) untuk tunanetra, 0.3 untuk profil lain.
 * - D3: bobot utama (2.0) untuk tuli, 0.3 untuk profil lain.
 */
export const CRITERION_MULTIPLIER_OVERRIDES: Record<
  string,
  Record<ProfileCode, number>
> = {
  B2: { WHEELCHAIR: 0.3, BLIND: 2.0, DEAF: 0.3, ELDERLY: 0.3 },
  D1: { WHEELCHAIR: 0.3, BLIND: 2.0, DEAF: 0.3, ELDERLY: 0.3 },
  D3: { WHEELCHAIR: 0.3, BLIND: 0.3, DEAF: 2.0, ELDERLY: 0.3 },
};

export function getCriterionMultiplier(
  criterionCode: string,
  categoryCode: CategoryCode,
  profileCode: ProfileCode
): number {
  const override = CRITERION_MULTIPLIER_OVERRIDES[criterionCode];
  if (override) {
    return override[profileCode];
  }
  return CATEGORY_MULTIPLIERS[categoryCode][profileCode];
}

// ============================================================================
// 5. Ambang Label Skor & Token WCAG AA (docs/CONTRACT.md §2.2 & docs/DESIGN.md §2.2)
// ============================================================================

export const SCORE_THRESHOLDS = {
  veryAccessible: 80,
  fairlyAccessible: 60,
  limited: 40,
} as const;

export const SCORE_LABELS: Record<ScoreLabelKey, ScoreLabelToken> = {
  very_accessible: {
    label_key: "very_accessible",
    label: "Sangat aksesibel",
    color: "#0B7A62",
    tint: "#E3F3EE",
    icon: "circle-check",
  },
  fairly_accessible: {
    label_key: "fairly_accessible",
    label: "Cukup aksesibel",
    color: "#6E6200",
    tint: "#F6F0C8",
    icon: "triangle-alert",
  },
  limited: {
    label_key: "limited",
    label: "Aksesibilitas terbatas",
    color: "#B33A08",
    tint: "#FCE6DA",
    icon: "diamond-minus",
  },
  hard_to_access: {
    label_key: "hard_to_access",
    label: "Sulit diakses",
    color: "#7C2D6B",
    tint: "#F3E1EF",
    icon: "square-x",
  },
  unavailable: {
    label_key: "unavailable",
    label: "Data belum tersedia",
    color: "#455A64",
    tint: "#E8EEF0",
    icon: "circle-help",
  },
};

/**
 * Pembulatan tunggal (bilangan bulat 0–100) yang dipakai konsisten di PlaceScore,
 * API JSON, penentuan ambang label (80/60/40), pin peta, dan halaman detail
 * agar angka tampilan tidak pernah bertentangan dengan labelnya.
 */
export function roundScore(rawScore: number): number {
  return Math.round(rawScore);
}

export function getScoreLabel(score: number | null): ScoreLabelToken {
  if (score === null || Number.isNaN(score)) {
    return SCORE_LABELS.unavailable;
  }

  const normalized = roundScore(score);

  if (normalized >= SCORE_THRESHOLDS.veryAccessible) {
    return SCORE_LABELS.very_accessible;
  }
  if (normalized >= SCORE_THRESHOLDS.fairlyAccessible) {
    return SCORE_LABELS.fairly_accessible;
  }
  if (normalized >= SCORE_THRESHOLDS.limited) {
    return SCORE_LABELS.limited;
  }
  return SCORE_LABELS.hard_to_access;
}

// ============================================================================
// 6. Kualitas Data & Feature Flags Bobot Kontributor (PRD §9)
// ============================================================================

export const DATA_QUALITY_THRESHOLDS = {
  minCompleteness: 0.4, // 40%
  minContributors: 2,
} as const;

export function isDataLimited(
  completeness: number,
  contributorCount: number
): boolean {
  return (
    completeness < DATA_QUALITY_THRESHOLDS.minCompleteness ||
    contributorCount < DATA_QUALITY_THRESHOLDS.minContributors
  );
}

export const SCORING_FLAGS = {
  enableAdvancedContributorWeights: false,
  enableAgeDecay: false,
} as const;

export const CONTRIBUTOR_WEIGHTS = {
  default: 1.0,
  verifiedPhoto: 1.5,
  trustedOrAdmin: 2.0,
  minTrustLevel: 2,
  ageDecayMonths: 12,
  ageDecayFactor: 0.5,
} as const;

// ============================================================================
// 7. Kategori Fasilitas Publik Awal (untuk Seed)
// ============================================================================

export const INITIAL_PLACE_CATEGORIES: readonly InitialCategoryDefinition[] = [
  { slug: "rumah-sakit", name: "Rumah sakit dan puskesmas" },
  { slug: "stasiun", name: "Stasiun, terminal, dan halte" },
  { slug: "kampus", name: "Kampus dan sekolah" },
  { slug: "kantor-layanan", name: "Kantor layanan publik" },
  { slug: "perpustakaan", name: "Perpustakaan dan ruang baca" },
  { slug: "taman", name: "Taman dan ruang terbuka" },
  { slug: "pusat-belanja", name: "Pasar dan pusat perbelanjaan" },
  { slug: "tempat-ibadah", name: "Tempat ibadah" },
] as const;

// ============================================================================
// 8. Laporan Hambatan & Fasilitas Rusak — P1 (IssueReport)
// ============================================================================

export type IssueCategoryCode =
  | "GUIDING_BLOCK"
  | "RAMP_OR_ACCESS"
  | "ELEVATOR_OR_LIFT"
  | "TOILET"
  | "CROSSING_OR_PATH"
  | "OTHER";

export type IssueCategoryApiCode =
  | "guiding_block"
  | "ramp_or_access"
  | "elevator_or_lift"
  | "toilet"
  | "crossing_or_path"
  | "other";

export type IssueSeverityCode = "CRITICAL" | "MODERATE";
export type IssueSeverityApiCode = "critical" | "moderate";

export const ISSUE_CATEGORIES: readonly {
  code: IssueCategoryCode;
  apiCode: IssueCategoryApiCode;
  label: string;
  hint: string;
}[] = [
  {
    code: "GUIDING_BLOCK",
    apiCode: "guiding_block",
    label: "Guiding block rusak / salah arah",
    hint: "Jalur pemandu tunanetra terputus, terkelupas, tertimpa barang, atau mengarah ke lubang/halangan.",
  },
  {
    code: "RAMP_OR_ACCESS",
    apiCode: "ramp_or_access",
    label: "Ramp atau pintu akses terhalang",
    hint: "Ramp terlalu curam, berlubang, atau terhalang kendaraan/portal.",
  },
  {
    code: "ELEVATOR_OR_LIFT",
    apiCode: "elevator_or_lift",
    label: "Lift / eskalator rusak",
    hint: "Lift mati, tombol braille/suara tidak berfungsi, atau pintu lift bermasalah.",
  },
  {
    code: "TOILET",
    apiCode: "toilet",
    label: "Toilet aksesibel rusak / dikunci",
    hint: "Toilet disabilitas dikunci, dipakai gudang, pegangan lepas, atau sempit.",
  },
  {
    code: "CROSSING_OR_PATH",
    apiCode: "crossing_or_path",
    label: "Penyeberangan / jalur pejalan kaki berbahaya",
    hint: "Tidak ada trotoar aman, penyeberangan tanpa pelican crossing, atau selokan terbuka.",
  },
  {
    code: "OTHER",
    apiCode: "other",
    label: "Hambatan aksesibilitas lainnya",
    hint: "Kendala fisik atau layanan lain yang menyulitkan pengguna disabilitas dan lansia.",
  },
] as const;

export const ISSUE_SEVERITIES: readonly {
  code: IssueSeverityCode;
  apiCode: IssueSeverityApiCode;
  label: string;
  description: string;
}[] = [
  {
    code: "CRITICAL",
    apiCode: "critical",
    label: "Bahaya / tidak dapat dilalui",
    description:
      "Berisiko keselamatan (mis. guiding block mengarah ke parit/jalan raya, lift mati total, akses tertutup).",
  },
  {
    code: "MODERATE",
    apiCode: "moderate",
    label: "Perlu kehati-hatian",
    description:
      "Menghambat kenyamanan atau akses sementara, masih bisa dilewati dengan pendamping atau jalur alternatif.",
  },
] as const;

export const ISSUE_CATEGORY_BY_CODE = Object.fromEntries(
  ISSUE_CATEGORIES.map((item) => [item.code, item])
) as Record<IssueCategoryCode, (typeof ISSUE_CATEGORIES)[number]>;

export const ISSUE_SEVERITY_BY_CODE = Object.fromEntries(
  ISSUE_SEVERITIES.map((item) => [item.code, item])
) as Record<IssueSeverityCode, (typeof ISSUE_SEVERITIES)[number]>;
