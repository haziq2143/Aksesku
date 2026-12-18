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
