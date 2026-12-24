import { z } from "zod";
import { CRITERIA, type AnswerApiValue } from "@/config/scoring";
import type { IssueCategoryApiCode, IssueSeverityApiCode } from "@/config/issues";

export type AiPhotoQuality = "clear" | "blurry" | "irrelevant";

export type AiCriterionSuggestion = {
  code: string;
  value: AnswerApiValue;
  confidence: number;
  reason: string;
};

export type AiSafetyHazard = {
  detected: boolean;
  severity: IssueSeverityApiCode;
  category: IssueCategoryApiCode;
  title: string;
  description: string;
};

export type AiPhotoAuditResult = {
  photoQuality: AiPhotoQuality;
  qualityReason: string;
  detectedSummary: string;
  authenticityWarning: string | null;
  hazard: AiSafetyHazard | null;
  suggestions: AiCriterionSuggestion[];
  modelUsed: string;
};

export type ComputedSubmissionAiReport = {
  aiAuditSummary: string;
  aiPhotoQuality: AiPhotoQuality;
  aiMatchScore: number;
  aiMismatchFlags: string[];
};

export class GeminiAuditError extends Error {
  constructor(
    readonly code:
      | "INVALID_IMAGE_FORMAT"
      | "INVALID_API_KEY"
      | "MODEL_NOT_FOUND"
      | "RATE_LIMITED"
      | "EMPTY_RESPONSE"
      | "PARSE_ERROR"
      | "NETWORK_ERROR"
      | "UPSTREAM_ERROR",
    message: string,
    readonly httpStatus: number = 502
  ) {
    super(message);
    this.name = "GeminiAuditError";
  }
}

const VALID_CRITERIA_MAP = new Map(CRITERIA.map((c) => [c.code, c]));

const geminiSuggestionSchema = z.object({
  code: z.string(),
  value: z
    .string()
    .transform((v) => v.trim().toLowerCase())
    .pipe(z.enum(["yes", "partial", "no", "unknown"])),
  confidence: z.coerce.number().min(0).max(1).catch(0.75),
  reason: z
    .string()
    .nullish()
    .transform((v) => (v ?? "").trim().slice(0, 260)),
});

const geminiHazardSchema = z
  .object({
    detected: z.boolean().catch(false),
    severity: z
      .string()
      .transform((v) => v.trim().toLowerCase())
      .pipe(z.enum(["critical", "moderate"]))
      .catch("critical"),
    category: z
      .string()
      .transform((v) => v.trim().toLowerCase())
      .pipe(
        z.enum([
          "guiding_block",
          "ramp_or_access",
          "elevator_or_lift",
          "toilet",
          "crossing_or_path",
          "other",
        ])
      )
      .catch("other"),
    title: z
      .string()
      .nullish()
      .transform((v) => (v ?? "").trim().slice(0, 120)),
    description: z
      .string()
      .nullish()
      .transform((v) => (v ?? "").trim().slice(0, 400)),
  })
  .nullish();

const geminiAuditPayloadSchema = z.object({
  photo_quality: z
    .string()
    .transform((v) => v.trim().toLowerCase())
    .pipe(z.enum(["clear", "blurry", "irrelevant"])),
  quality_reason: z
    .string()
    .nullish()
    .transform((v) => (v ?? "").trim().slice(0, 320)),
  authenticity_warning: z
    .string()
    .nullish()
    .transform((v) => {
      const cleaned = (v ?? "").trim().slice(0, 260);
      return cleaned.length > 0 ? cleaned : null;
    }),
  detected_summary: z
    .string()
    .nullish()
    .transform((v) => (v ?? "Analisis visual selesai.").trim().slice(0, 480)),
  hazard: geminiHazardSchema,
  suggestions: z.array(geminiSuggestionSchema).catch([]),
});

/**
 * Validasi magic bytes gambar agar tidak hanya percaya Content-Type header klien.
 */
export function detectSafeImageMime(
  bytes: Uint8Array
): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // WEBP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export function buildGeminiAuditPrompt(placeName: string): string {
  const criteriaLines = CRITERIA.map(
    (c) => `- ${c.code} (${c.categoryName}): ${c.label} — ${c.helpText}`
  ).join("\n");

  return [
    `Anda adalah auditor keselamatan & aksesibilitas fasilitas publik untuk platform AksesKu di Indonesia.`,
    `Analisis foto yang diunggah untuk fasilitas: "${placeName}".`,
    ``,
    `ATURAN KETAT KESELAMATAN (WAJIB DIPATUHI):`,
    `- Jika fasilitas terlihat ADA namun membahayakan atau terhalang objek fisik (contoh: guiding block ditabrak/terhalang tiang listrik, kotak panel listrik menonjol setinggi kepala/dada di atas guiding block, motor parkir di atas jalur, pot/pohon menghalangi jalur kursi roda, ramp curam mengarah ke selokan/jalan tanpa pengaman), NILAI WAJIB "no" (TIDAK aman), BUKAN "yes" dan BUKAN "partial"!`,
    `- Periksa juga apakah foto mengandung watermark media/berita/stok (mis. Kompas, Detik, Shutterstock, ikon screenshot). Jika ya, isi "authenticity_warning" dengan peringatan singkat bahwa foto tampak merupakan foto media/repost, bukan foto kamera lapangan langsung.`,
    ``,
    `Tugas Anda:`,
    `1. Evaluasi kualitas & relevansi foto sebagai "photo_quality":`,
    `   - "clear": foto cukup jelas dan menampilkan area/fasilitas publik (trotoar, ramp, tangga, koridor, lift, toilet, pintu, parkir, dsb.).`,
    `   - "blurry": foto sangat buram, gelap ekstrem, atau objek tidak terbaca.`,
    `   - "irrelevant": foto tidak berkaitan dengan fasilitas publik / spam / selfie wajah / meme / layar kosong.`,
    `2. Tulis "detected_summary" (maks 2 kalimat Bahasa Indonesia) mengenai apa yang tampak pada foto termasuk potensi bahaya jika ada.`,
    `3. Isi "hazard" dengan "detected": true jika ada bahaya keselamatan atau hambatan fisik nyata pada jalur/fasilitas (mis. guiding block menabrak tiang/kotak panel menonjol, trotoar terhalang, ramp rusak), atau "detected": false jika aman.`,
    `4. Berikan "suggestions" HANYA untuk kriteria A1–F2 di bawah yang buktinya benar-benar terlihat di foto ini (nilai "yes", "partial", atau "no" beserta alasan singkat). Kriteria yang tidak tampak di foto cukup lewati.`,
    ``,
    `Daftar 17 kriteria AksesKu:`,
    criteriaLines,
    ``,
    `Keluarkan JSON VALID SAJA tanpa markdown dengan skema:`,
    `{`,
    `  "photo_quality": "clear" | "blurry" | "irrelevant",`,
    `  "quality_reason": "alasan singkat kualitas/relevansi foto",`,
    `  "authenticity_warning": null atau "Terlihat watermark media/berita (...) - verifikasi keaslian foto lapangan.",`,
    `  "detected_summary": "ringkasan visual fasilitas dan bahaya bila ada",`,
    `  "hazard": {`,
    `    "detected": true | false,`,
    `    "severity": "critical" | "moderate",`,
    `    "category": "guiding_block" | "ramp_or_access" | "elevator_or_lift" | "toilet" | "crossing_or_path" | "other",`,
    `    "title": "ringkasan singkat bahaya (mis. Guiding block terhalang tiang & kotak panel)",`,
    `    "description": "penjelasan risiko bagi pengguna disabilitas di foto"`,
    `  },`,
    `  "suggestions": [`,
    `    { "code": "D1", "value": "no", "confidence": 0.95, "reason": "Guiding block terhalang tiang dan kotak panel listrik menonjol yang berbahaya bagi tunanetra." }`,
    `  ]`,
    `}`,
  ].join("\n");
}

function extractJsonObject(raw: string): string {
  let cleaned = raw.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

export function parseGeminiAuditResponse(
  rawText: string,
  modelUsed: string
): AiPhotoAuditResult {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(extractJsonObject(rawText));
  } catch {
    throw new GeminiAuditError(
      "PARSE_ERROR",
      "Format jawaban AI belum valid JSON. Silakan klik Analisis Otomatis lagi.",
      502
    );
  }

  const parsed = geminiAuditPayloadSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new GeminiAuditError(
      "PARSE_ERROR",
      "Struktur jawaban AI tidak sesuai skema audit. Silakan coba lagi.",
      502
    );
  }

  const validated = parsed.data;
  const deduped = new Map<string, AiCriterionSuggestion>();
  for (const item of validated.suggestions) {
    const code = item.code.trim().toUpperCase();
    if (!VALID_CRITERIA_MAP.has(code)) continue;
    if (item.value === "unknown") continue;
    deduped.set(code, {
      code,
      value: item.value,
      confidence: Math.round(item.confidence * 100) / 100,
      reason: item.reason || "Terdeteksi dari analisis visual foto.",
    });
  }

  const hazard =
    validated.hazard && validated.hazard.detected && validated.hazard.title
      ? {
          detected: true,
          severity: validated.hazard.severity,
          category: validated.hazard.category,
          title: validated.hazard.title,
          description:
            validated.hazard.description || validated.detected_summary,
        }
      : null;

  return {
    photoQuality: validated.photo_quality,
    qualityReason:
      validated.quality_reason || "Foto selesai diperiksa oleh AI.",
    detectedSummary: validated.detected_summary,
    authenticityWarning: validated.authenticity_warning ?? null,
    hazard,
    suggestions: Array.from(deduped.values()),
    modelUsed,
  };
}

/**
 * Moderasi lapis pertama (server-side):
 * membandingkan saran bukti foto AI terhadap jawaban checklist yang benar-benar
 * dikirim kontributor agar spam/ketidakcocokan terlihat jelas oleh admin.
 */
export function evaluateSubmissionAgainstAi(input: {
  photoQuality: AiPhotoQuality;
  qualityReason?: string;
  authenticityWarning?: string | null;
  hazard?: {
    detected: boolean;
    severity?: string;
    title?: string;
  } | null;
  detectedSummary: string;
  aiSuggestions: ReadonlyArray<{
    code: string;
    value: AnswerApiValue;
    reason?: string;
  }>;
  submittedAnswers: Readonly<Record<string, AnswerApiValue>>;
}): ComputedSubmissionAiReport {
  const flags: string[] = [];

  if (input.hazard?.detected && input.hazard.title) {
    flags.push(
      `Bahaya keselamatan terdeteksi AI (${
        input.hazard.severity === "critical" ? "KRITIS" : "SEDANG"
      }): ${input.hazard.title}`
    );
  }
  if (input.authenticityWarning) {
    flags.push(`Keaslian foto perlu dicek: ${input.authenticityWarning}`);
  }

  if (input.photoQuality === "blurry") {
    flags.push(
      `Kualitas foto buram/kurang jelas${
        input.qualityReason ? `: ${input.qualityReason}` : "."
      }`
    );
  } else if (input.photoQuality === "irrelevant") {
    flags.push(
      `Foto dinilai tidak relevan dengan fasilitas${
        input.qualityReason ? `: ${input.qualityReason}` : "."
      }`
    );
  }

  const labelByVal: Record<AnswerApiValue, string> = {
    yes: "Ya",
    partial: "Sebagian",
    no: "Tidak",
    unknown: "Tidak tahu",
  };

  let comparedCount = 0;
  let scoreAcc = 0;

  for (const suggestion of input.aiSuggestions) {
    if (suggestion.value === "unknown") continue;
    const submitted = input.submittedAnswers[suggestion.code];
    if (!submitted || submitted === "unknown") continue;

    comparedCount += 1;
    if (submitted === suggestion.value) {
      scoreAcc += 1;
      continue;
    }

    const isOpposite =
      (suggestion.value === "no" && submitted === "yes") ||
      (suggestion.value === "yes" && submitted === "no");

    if (isOpposite) {
      const criterionLabel =
        VALID_CRITERIA_MAP.get(suggestion.code)?.label ?? suggestion.code;
      flags.push(
        `Ketidaksesuaian ${suggestion.code} (${criterionLabel}): foto mengindikasikan "${labelByVal[suggestion.value]}"${
          suggestion.reason ? ` (${suggestion.reason})` : ""
        }, tetapi jawaban diisi "${labelByVal[submitted]}".`
      );
    } else {
      scoreAcc += 0.5;
      flags.push(
        `Perbedaan tingkat pada ${suggestion.code}: foto mendeteksi "${labelByVal[suggestion.value]}", kontributor memilih "${labelByVal[submitted]}".`
      );
    }
  }

  let matchScore =
    comparedCount > 0 ? Math.round((scoreAcc / comparedCount) * 100) : 100;
  if (input.photoQuality === "irrelevant") {
    matchScore = Math.min(matchScore, 20);
  } else if (input.photoQuality === "blurry") {
    matchScore = Math.min(matchScore, 60);
  }

  return {
    aiAuditSummary: input.detectedSummary.slice(0, 480),
    aiPhotoQuality: input.photoQuality,
    aiMatchScore: matchScore,
    aiMismatchFlags: flags.slice(0, 10),
  };
}

function classifyGeminiHttpError(status: number, bodyText: string): GeminiAuditError {
  const lower = bodyText.toLowerCase();
  if (
    status === 401 ||
    status === 403 ||
    lower.includes("api key not valid") ||
    lower.includes("api_key_invalid")
  ) {
    return new GeminiAuditError(
      "INVALID_API_KEY",
      "GEMINI_API_KEY tidak valid atau belum aktif di Google AI Studio. Periksa kembali .env server.",
      502
    );
  }
  if (status === 404 || lower.includes("is not found for api version") || lower.includes("no longer available")) {
    return new GeminiAuditError(
      "MODEL_NOT_FOUND",
      "Model Gemini tidak ditemukan atau sudah dinonaktifkan untuk API key ini. Gunakan GEMINI_MODEL=\"gemini-3.5-flash-lite\" atau \"gemini-flash-latest\".",
      502
    );
  }
  if (status === 429 || lower.includes("resource_exhausted") || lower.includes("quota")) {
    return new GeminiAuditError(
      "RATE_LIMITED",
      "Kuota Free Tier Gemini sedang penuh sementara. Tunggu beberapa saat lalu coba lagi.",
      429
    );
  }
  return new GeminiAuditError(
    "UPSTREAM_ERROR",
    `Layanan Gemini mengembalikan status ${status}. Coba beberapa saat lagi atau isi checklist manual.`,
    502
  );
}

async function callSingleGeminiModel(input: {
  model: string;
  mimeType: string;
  base64Data: string;
  prompt: string;
  apiKey: string;
}): Promise<AiPhotoAuditResult> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    input.model
  )}:generateContent?key=${encodeURIComponent(input.apiKey)}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: input.prompt },
              {
                inlineData: {
                  mimeType: input.mimeType,
                  data: input.base64Data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
          maxOutputTokens: 1200,
        },
      }),
    });
  } catch (err) {
    clearTimeout(timeoutId);
    const isTimeout = err instanceof Error && err.name === "AbortError";
    throw new GeminiAuditError(
      isTimeout ? "UPSTREAM_ERROR" : "NETWORK_ERROR",
      isTimeout
        ? "Permintaan ke model Gemini ini melewati batas waktu (15 detik)."
        : "Server tidak dapat terhubung ke API Gemini. Periksa koneksi internet server lalu coba lagi.",
      504
    );
  }
  clearTimeout(timeoutId);

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    console.error(`Gemini API HTTP ${response.status} [${input.model}]:`, errText.slice(0, 300));
    throw classifyGeminiHttpError(response.status, errText);
  }

  const json = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      finishReason?: string;
    }>;
  };

  const parts = json.candidates?.[0]?.content?.parts ?? [];
  // Pada Gemini 2.5 (thinking model), abaikan part `thought: true` dan gabungkan teks jawaban JSON.
  const textPart =
    parts
      .filter((p) => !p.thought && typeof p.text === "string")
      .map((p) => p.text!)
      .join("\n")
      .trim() ||
    parts
      .filter((p) => typeof p.text === "string")
      .map((p) => p.text!)
      .join("\n")
      .trim();

  if (!textPart) {
    throw new GeminiAuditError(
      "EMPTY_RESPONSE",
      "Gemini tidak mengembalikan hasil analisis untuk foto ini. Coba gunakan foto lain yang lebih terang.",
      502
    );
  }

  return parseGeminiAuditResponse(textPart, input.model);
}

export async function analyzeAccessibilityPhotoWithGemini(input: {
  imageBytes: Uint8Array;
  placeName: string;
  apiKey: string;
  model?: string;
}): Promise<AiPhotoAuditResult> {
  const mimeType = detectSafeImageMime(input.imageBytes);
  if (!mimeType) {
    throw new GeminiAuditError(
      "INVALID_IMAGE_FORMAT",
      "Format foto tidak didukung. Gunakan file JPEG, PNG, atau WEBP.",
      422
    );
  }

  const primaryModel = (
    input.model?.trim() || "gemini-flash-lite-latest"
  ).replace(/^models\//, "");
  const candidateModels = Array.from(
    new Set([
      primaryModel,
      "gemini-flash-lite-latest",
      "gemini-3.5-flash-lite",
      "gemini-3.5-flash",
      "gemini-flash-latest",
    ])
  );

  const base64Data = Buffer.from(input.imageBytes).toString("base64");
  const prompt = buildGeminiAuditPrompt(input.placeName);

  let lastError: GeminiAuditError | null = null;
  for (const model of candidateModels) {
    try {
      return await callSingleGeminiModel({
        model,
        mimeType,
        base64Data,
        prompt,
        apiKey: input.apiKey,
      });
    } catch (error) {
      if (!(error instanceof GeminiAuditError)) {
        throw error;
      }
      lastError = error;
      // Jangan coba model cadangan jika masalahnya API key tidak valid atau koneksi terputus
      if (
        error.code === "INVALID_API_KEY" ||
        error.code === "NETWORK_ERROR" ||
        error.code === "INVALID_IMAGE_FORMAT"
      ) {
        throw error;
      }
    }
  }

  throw (
    lastError ??
    new GeminiAuditError(
      "UPSTREAM_ERROR",
      "Layanan analisis foto AI sedang tidak tersedia. Silakan lanjutkan pengisian checklist manual.",
      502
    )
  );
}
