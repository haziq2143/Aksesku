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

export type IssueDurationHours = 24 | 48 | 72;

export const ISSUE_DURATION_OPTIONS: readonly {
  hours: IssueDurationHours;
  label: string;
  hint: string;
}[] = [
  {
    hours: 24,
    label: "24 jam (gangguan harian)",
    hint: "Contoh: akses parkir terhalang atau perbaikan ringan harian.",
  },
  {
    hours: 48,
    label: "48 jam (2 hari)",
    hint: "Contoh: lift sedang diperbaiki atau toilet aksesibel ditutup sementara.",
  },
  {
    hours: 72,
    label: "72 jam (3 hari)",
    hint: "Contoh: trotoar dibongkar atau jalur pemandu rusak berat.",
  },
] as const;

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
    hint: "Tidak ada trotoar aman, trotoar sedang dibongkar, atau selokan terbuka.",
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
  penaltyPoints: number;
  description: string;
}[] = [
  {
    code: "CRITICAL",
    apiCode: "critical",
    label: "Bahaya / tidak dapat dilalui",
    penaltyPoints: 15,
    description:
      "Berisiko keselamatan (mis. guiding block mengarah ke parit, lift mati total, akses tertutup). Menurunkan skor efektif sementara -15 poin.",
  },
  {
    code: "MODERATE",
    apiCode: "moderate",
    label: "Perlu kehati-hatian",
    penaltyPoints: 7,
    description:
      "Menghambat akses sementara, masih bisa dilewati dengan jalur alternatif. Menurunkan skor efektif sementara -7 poin.",
  },
] as const;

export const MAX_ISSUE_PENALTY_POINTS = 35;

export const ISSUE_CATEGORY_BY_CODE = Object.fromEntries(
  ISSUE_CATEGORIES.map((item) => [item.code, item])
) as Record<IssueCategoryCode, (typeof ISSUE_CATEGORIES)[number]>;

export const ISSUE_SEVERITY_BY_CODE = Object.fromEntries(
  ISSUE_SEVERITIES.map((item) => [item.code, item])
) as Record<IssueSeverityCode, (typeof ISSUE_SEVERITIES)[number]>;

/**
 * Menghitung penalti real-time dari daftar laporan hambatan aktif (APPROVED & belum kedaluwarsa).
 * Deterministik dan dibatasi maksimum MAX_ISSUE_PENALTY_POINTS (35 poin).
 */
export function calculateActiveIssuePenalty(
  activeIssues: ReadonlyArray<{ severity: IssueSeverityCode | IssueSeverityApiCode }>
): number {
  let penalty = 0;
  for (const issue of activeIssues) {
    const code = issue.severity.toUpperCase() as IssueSeverityCode;
    penalty += ISSUE_SEVERITY_BY_CODE[code]?.penaltyPoints ?? 0;
  }
  return Math.min(MAX_ISSUE_PENALTY_POINTS, penalty);
}

/**
 * Menerapkan penalti hambatan aktif ke skor dasar (0..100).
 * Jika baseScore null, tetap null (tidak pernah mengarang skor).
 */
export function applyIssuePenaltyToScore(
  baseScore: number | null,
  penaltyPoints: number
): number | null {
  if (baseScore === null) return null;
  if (penaltyPoints <= 0) return baseScore;
  return Math.max(0, Math.round((baseScore - penaltyPoints) * 100) / 100);
}
