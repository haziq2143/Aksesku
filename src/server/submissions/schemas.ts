import { z } from "zod";
import { CRITERIA, type AnswerApiValue, type AnswerValue } from "@/config/scoring";

const VALID_CRITERION_CODES = new Set<string>(CRITERIA.map((c) => c.code));

export const ANSWER_API_TO_PRISMA: Record<AnswerApiValue, AnswerValue> = {
  yes: "YES",
  partial: "PARTIAL",
  no: "NO",
  unknown: "UNKNOWN",
};

export const registerUserSchema = z.object({
  name: z
    .string({ message: "Nama lengkap wajib diisi." })
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(80, "Nama maksimal 80 karakter."),
  email: z
    .string({ message: "Email wajib diisi." })
    .trim()
    .toLowerCase()
    .email("Format email tidak valid.")
    .max(160, "Email maksimal 160 karakter."),
  password: z
    .string({ message: "Kata sandi wajib diisi." })
    .min(8, "Kata sandi minimal 8 karakter.")
    .max(128, "Kata sandi maksimal 128 karakter.")
    .refine((value) => new TextEncoder().encode(value).length <= 72, {
      // bcrypt hanya memproses 72 byte pertama; tolak sejak awal agar tidak ada
      // dua kata sandi berbeda yang diam-diam dianggap sama.
      message: "Kata sandi maksimal 72 byte (gunakan karakter ASCII atau lebih pendek).",
    }),
});

export type RegisterUserInput = z.infer<typeof registerUserSchema>;

const answerApiValueSchema = z.enum(["yes", "partial", "no", "unknown"], {
  message: "Jawaban harus salah satu dari: Ya, Sebagian, Tidak, atau Tidak tahu.",
});

const aiAuditContextSchema = z
  .object({
    photoQuality: z.enum(["clear", "blurry", "irrelevant"]),
    qualityReason: z.string().trim().max(320).optional(),
    authenticityWarning: z.string().trim().max(260).nullable().optional(),
    hazard: z
      .object({
        detected: z.boolean(),
        severity: z.enum(["critical", "moderate"]),
        title: z.string().trim().max(120),
      })
      .nullable()
      .optional(),
    detectedSummary: z.string().trim().max(480),
    suggestions: z
      .array(
        z.object({
          code: z.string().trim().max(10),
          value: answerApiValueSchema,
          reason: z.string().trim().max(260).optional(),
        })
      )
      .max(20),
  })
  .optional();

export const submitChecklistSchema = z
  .object({
    placeId: z
      .string({ message: "ID lokasi wajib diisi." })
      .trim()
      .min(1, "ID lokasi tidak valid."),
    answers: z.record(z.string(), answerApiValueSchema, {
      message: "Daftar jawaban checklist wajib diisi.",
    }),
    notes: z
      .string()
      .trim()
      .max(1000, "Catatan maksimal 1000 karakter.")
      .optional()
      .transform((val) => (val && val.length > 0 ? val : null)),
    aiAudit: aiAuditContextSchema,
  })
  .superRefine((data, ctx) => {
    const entries = Object.entries(data.answers);

    for (const [code] of entries) {
      if (!VALID_CRITERION_CODES.has(code)) {
        ctx.addIssue({
          code: "custom",
          path: ["answers", code],
          message: `Kode kriteria '${code}' tidak dikenal.`,
        });
      }
    }

    const hasNonUnknown = entries.some(([, value]) => value !== "unknown");
    if (!hasNonUnknown) {
      ctx.addIssue({
        code: "custom",
        path: ["answers"],
        message:
          "Minimal satu item checklist harus dijawab selain 'Tidak tahu'.",
      });
    }
  });

export type SubmitChecklistInput = z.input<typeof submitChecklistSchema>;
export type ParsedSubmitChecklist = z.output<typeof submitChecklistSchema>;

function requiredCoordinateSchema(opts: {
  label: string;
  min: number;
  max: number;
}) {
  return z.preprocess(
    (raw) => {
      if (raw === null || raw === undefined) return NaN;
      if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (trimmed === "") return NaN;
        return Number(trimmed);
      }
      return raw;
    },
    z
      .number({ message: `Koordinat ${opts.label} wajib diisi.` })
      .refine((v) => Number.isFinite(v), {
        message: `Koordinat ${opts.label} wajib diisi dengan angka yang valid.`,
      })
      .refine((v) => v >= opts.min && v <= opts.max, {
        message: `${opts.label} harus di antara ${opts.min} dan ${opts.max}.`,
      })
  );
}

export const proposePlaceSchema = z
  .object({
    name: z
      .string({ message: "Nama tempat wajib diisi." })
      .trim()
      .min(1, "Nama tempat wajib diisi.")
      .max(150, "Nama tempat maksimal 150 karakter."),
    categoryId: z
      .string({ message: "Kategori wajib dipilih." })
      .trim()
      .min(1, "Kategori wajib dipilih."),
    address: z
      .string()
      .trim()
      .max(255, "Alamat maksimal 255 karakter.")
      .optional()
      .transform((val) => (val && val.length > 0 ? val : null)),
    lat: requiredCoordinateSchema({
      label: "lintang (lat)",
      min: -90,
      max: 90,
    }),
    lng: requiredCoordinateSchema({
      label: "bujur (lng)",
      min: -180,
      max: 180,
    }),
  })
  .superRefine((data, ctx) => {
    // Tolak Null Island (0, 0) yang biasanya berasal dari input koordinat kosong.
    if (data.lat === 0 && data.lng === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["lat"],
        message:
          "Koordinat tidak boleh (0, 0). Pilih titik lokasi langsung di peta atau isi koordinat yang valid.",
      });
      ctx.addIssue({
        code: "custom",
        path: ["lng"],
        message:
          "Koordinat tidak boleh (0, 0). Pilih titik lokasi langsung di peta atau isi koordinat yang valid.",
      });
    }
  });

export type ProposePlaceInput = z.input<typeof proposePlaceSchema>;
export type ParsedProposePlace = z.output<typeof proposePlaceSchema>;
