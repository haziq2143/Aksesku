import { z } from "zod";
import type { IssueCategoryCode, IssueSeverityCode } from "@/config/scoring";

export const ISSUE_CATEGORY_VALUES = [
  "GUIDING_BLOCK",
  "RAMP_OR_ACCESS",
  "ELEVATOR_OR_LIFT",
  "TOILET",
  "CROSSING_OR_PATH",
  "OTHER",
] as const satisfies readonly IssueCategoryCode[];

export const ISSUE_SEVERITY_VALUES = [
  "CRITICAL",
  "MODERATE",
] as const satisfies readonly IssueSeverityCode[];

const CATEGORY_MAP: Record<string, IssueCategoryCode> = {
  guiding_block: "GUIDING_BLOCK",
  GUIDING_BLOCK: "GUIDING_BLOCK",
  ramp_or_access: "RAMP_OR_ACCESS",
  RAMP_OR_ACCESS: "RAMP_OR_ACCESS",
  elevator_or_lift: "ELEVATOR_OR_LIFT",
  ELEVATOR_OR_LIFT: "ELEVATOR_OR_LIFT",
  toilet: "TOILET",
  TOILET: "TOILET",
  crossing_or_path: "CROSSING_OR_PATH",
  CROSSING_OR_PATH: "CROSSING_OR_PATH",
  other: "OTHER",
  OTHER: "OTHER",
};

const SEVERITY_MAP: Record<string, IssueSeverityCode> = {
  critical: "CRITICAL",
  CRITICAL: "CRITICAL",
  moderate: "MODERATE",
  MODERATE: "MODERATE",
};

export const createIssueReportSchema = z.object({
  placeId: z
    .string({ message: "Lokasi wajib dipilih." })
    .trim()
    .min(1, "Lokasi wajib dipilih."),
  category: z
    .string({ message: "Jenis hambatan wajib dipilih." })
    .trim()
    .transform((val) => CATEGORY_MAP[val] ?? null)
    .refine(
      (val): val is IssueCategoryCode => val !== null,
      "Jenis hambatan tidak valid."
    ),
  severity: z
    .string({ message: "Tingkat risiko hambatan wajib dipilih." })
    .trim()
    .default("MODERATE")
    .transform((val) => SEVERITY_MAP[val] ?? null)
    .refine(
      (val): val is IssueSeverityCode => val !== null,
      "Tingkat risiko hambatan tidak valid."
    ),
  title: z
    .string({ message: "Ringkasan hambatan wajib diisi." })
    .trim()
    .min(5, "Ringkasan hambatan minimal 5 karakter.")
    .max(120, "Ringkasan hambatan maksimal 120 karakter."),
  description: z
    .string({ message: "Detail hambatan wajib diisi." })
    .trim()
    .min(10, "Detail hambatan minimal 10 karakter agar mudah ditindaklanjuti.")
    .max(800, "Detail hambatan maksimal 800 karakter."),
});

export const issueIdSchema = z.object({
  issueId: z
    .string({ message: "ID laporan hambatan wajib diisi." })
    .trim()
    .min(1, "ID laporan hambatan tidak valid."),
});

export type CreateIssueReportInput = z.input<typeof createIssueReportSchema>;
export type IssueModerationInput = z.infer<typeof issueIdSchema>;
