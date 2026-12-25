import { createHash } from "node:crypto";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import type { ProfileApiCode } from "@/config/scoring";
import type { ArAlertStatus, ArPosition, ArScanMode } from "@/lib/localDetector";

export const AR_BARRIER_TYPES = [
  "stairs",
  "uneven_surface",
  "obstacle",
  "narrow_door",
  "vehicle",
  "traffic_light",
  "crosswalk",
  "safe_feature",
  "none",
] as const;

export type ArBarrierType = (typeof AR_BARRIER_TYPES)[number];

export type ArScanResult = {
  status: ArAlertStatus;
  label: string;
  voiceAlert: string;
  position: ArPosition;
  barrierType: ArBarrierType;
  confidence: number;
};

export const arScanRequestSchema = z.object({
  imageBase64: z.string().min(40, "Gambar tidak valid.").max(8_000_000),
  profile: z.enum(["wheelchair", "blind", "deaf", "elderly"]).default("wheelchair"),
  mode: z.enum(["barrier", "crosswalk"]).default("barrier"),
  // Ringkasan objek yang sudah dideteksi radar lokal (mis. "Sepeda motor di sebelah kiri (mendekat)")
  localHints: z.array(z.string().trim().max(80)).max(6).optional(),
});

export const arScanOutputSchema = z.object({
  status: z.enum(["SAFE", "WARNING", "DANGER"]),
  label: z.string().trim().min(1).max(60),
  voiceAlert: z.string().trim().min(1).max(200),
  position: z.enum(["left", "center", "right"]).catch("center"),
  barrierType: z.enum(AR_BARRIER_TYPES).catch("none"),
  confidence: z.coerce.number().min(0).max(1).catch(0.75),
});

const UNSAFE_CROSSWALK_COMMAND_REGEX =
  /\b(jalan\s*sekarang|seberang\s*sekarang|silakan\s*menyeberang|ayo\s*jalan|aman\s*untuk\s*langsung\s*jalan)\b/i;

/**
 * Menjaga aturan keselamatan wajib Mode Menyeberang:
 * Tidak pernah memberi perintah mutlak ("Jalan sekarang!"), selalu faktual & hati-hati.
 */
export function sanitizeArScanResult(
  raw: ArScanResult,
  mode: ArScanMode
): ArScanResult {
  const shortLabel = raw.label.split(/\s+/).slice(0, 4).join(" ").trim();
  let voiceAlert = raw.voiceAlert.replace(/\s+/g, " ").trim();

  if (mode === "crosswalk" && UNSAFE_CROSSWALK_COMMAND_REGEX.test(voiceAlert)) {
    voiceAlert =
      "Tidak ada kendaraan terdeteksi di depan, tetap pastikan sekitar aman sebelum menyeberang.";
  }

  // Batasi maksimal 15 kata agar ringkas & tidak telat diucapkan
  const words = voiceAlert.split(/\s+/);
  if (words.length > 15) {
    voiceAlert = `${words.slice(0, 15).join(" ")}.`;
  }

  return {
    ...raw,
    label: shortLabel || "Hasil pindai",
    voiceAlert,
  };
}

const PROFILE_DESC: Record<ProfileApiCode, string> = {
  wheelchair: "Pengguna Kursi Roda (sensitif terhadap tangga tanpa ramp, trotoar rusak, pintu sempit, genangan, dan kemiringan curam)",
  blind: "Pengguna Tunanetra (sensitif terhadap tiang/kotak listrik di atas guiding block, lubang, benda menggantung setinggi kepala, dan kendaraan mendekat)",
  deaf: "Pengguna Tuli (membutuhkan informasi visual jelas mengenai rambu, kendaraan mendekat, dan hambatan jalur)",
  elderly: "Lansia (sensitif terhadap permukaan licin/tidak rata, tangga tanpa pegangan/handrail, dan kendaraan)",
};

function buildHintsBlock(localHints: readonly string[] | undefined): string {
  const hints = (localHints ?? [])
    .map((h) => h.replace(/[\r\n]+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 6);
  if (hints.length === 0) return "";
  return [
    "",
    `Radar objek lokal di kamera pengguna sudah mendeteksi: ${hints.join("; ")}.`,
    "Gunakan ini hanya sebagai petunjuk tambahan, tetap verifikasi dari gambar.",
    "JANGAN menyatakan SAFE bila radar lokal menunjukkan kendaraan mendekat atau objek sangat dekat.",
  ].join("\n");
}

function buildPrompt(
  profile: ProfileApiCode,
  mode: ArScanMode,
  localHints?: readonly string[]
): string {
  return buildBasePrompt(profile, mode) + buildHintsBlock(localHints);
}

function buildBasePrompt(profile: ProfileApiCode, mode: ArScanMode): string {
  if (mode === "crosswalk") {
    return [
      "Anda adalah asisten keselamatan penyeberangan jalan (Crosswalk Assist) untuk aplikasi AksesKu.",
      `Profil pengguna aktif: ${PROFILE_DESC[profile]}.`,
      "Analisis gambar jalan/penyeberangan ini untuk mendeteksi:",
      "1. Keberadaan zebra cross / area penyeberangan.",
      "2. Status lampu penyeberangan pejalan kaki (merah / hijau / tidak terlihat).",
      "3. Kendaraan (mobil, motor, bus, truk, sepeda) yang berhenti atau melaju di kiri, tengah, atau kanan.",
      "ATURAN KESELAMATAN WAJIB:",
      "- JANGAN PERNAH memberi perintah mutlak seperti 'Jalan sekarang!' atau 'Silakan menyeberang sekarang!'.",
      "- Gunakan bahasa informasional faktual Bahasa Indonesia, maksimal 15 kata.",
      "- Contoh DANGER: 'Tunggu, terdeteksi kendaraan melaju dari sebelah kiri dekat zebra cross.'",
      "- Contoh WARNING: 'Lampu penyeberangan tidak terlihat jelas, perhatikan kendaraan di sekitar Anda.'",
      "- Contoh SAFE: 'Tidak ada kendaraan terdeteksi di depan, tetap pastikan sekitar aman sebelum menyeberang.'",
      "- Label singkat maksimal 4 kata Bahasa Indonesia.",
    ].join("\n");
  }

  return [
    "Anda adalah auditor aksesibilitas real-time untuk aplikasi AksesKu.",
    `Profil pengguna aktif: ${PROFILE_DESC[profile]}.`,
    "Analisis gambar lingkungan depan pengguna untuk mendeteksi hambatan atau fitur ramah akses:",
    "- Hambatan berbahaya (DANGER): tiang/kotak listrik menghalangi guiding block, tangga curam tanpa ramp bagi kursi roda, lubang besar/trotoar ambles, kendaraan menghalangi penuh.",
    "- Hambatan sedang (WARNING): trotoar tidak rata, pintu sempit, halangan parsial di jalur, kurang pegangan (handrail).",
    "- Aman/Ramah (SAFE): jalur rata bersih, ramp landai dengan handrail, guiding block bersih tak terhalang.",
    "Aturan output:",
    "- Gunakan Bahasa Indonesia natural yang jelas.",
    "- `label`: maksimal 4 kata singkat.",
    "- `voiceAlert`: peringatan suara natural maksimal 15 kata.",
    "- `position`: posisi dominan hambatan/fitur ('left', 'center', atau 'right').",
  ].join("\n");
}

function parseDataUrl(imageBase64: string): { mimeType: string; data: string } {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(
    imageBase64.trim()
  );
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { mimeType: "image/jpeg", data: imageBase64.trim() };
}

function getModelCandidates(): string[] {
  const configured = process.env.GEMINI_MODEL?.trim();
  const defaults = [
    "gemini-flash-lite-latest",
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-flash-latest",
  ];
  const all = configured ? [configured, ...defaults] : defaults;
  return [...new Set(all)];
}

// ---------------------------------------------------------------------------
// Proteksi kuota Free Tier Gemini: cache hasil singkat + jeda global saat 429
// ---------------------------------------------------------------------------
type CachedScan = { at: number; data: ArScanResult; modelUsed: string };

const SCAN_CACHE_TTL_MS = 45_000;
const SCAN_CACHE_MAX = 40;
const QUOTA_BACKOFF_MS = 20_000;
const TOTAL_DEADLINE_MS = 15_000;
const PER_MODEL_TIMEOUT_MS = 8_000;

const scanCache = new Map<string, CachedScan>();
let quotaBackoffUntil = 0;

export function buildArScanCacheKey(input: {
  data: string;
  profile: ProfileApiCode;
  mode: ArScanMode;
  localHints?: readonly string[];
}): string {
  return createHash("sha256")
    .update(`${input.profile}|${input.mode}|${(input.localHints ?? []).join(",")}|`)
    .update(input.data)
    .digest("hex");
}

function readCache(key: string, now: number): CachedScan | null {
  const hit = scanCache.get(key);
  if (!hit) return null;
  if (now - hit.at > SCAN_CACHE_TTL_MS) {
    scanCache.delete(key);
    return null;
  }
  return hit;
}

function writeCache(key: string, value: CachedScan): void {
  scanCache.set(key, value);
  if (scanCache.size > SCAN_CACHE_MAX) {
    const oldestKey = scanCache.keys().next().value;
    if (oldestKey !== undefined) scanCache.delete(oldestKey);
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("TIMEOUT")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

export async function analyzeArFrameWithGemini(input: {
  imageBase64: string;
  profile: ProfileApiCode;
  mode: ArScanMode;
  localHints?: readonly string[];
}): Promise<
  | { ok: true; data: ArScanResult; modelUsed: string; cached?: boolean }
  | { ok: false; fallback: true; reason: string }
> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      fallback: true,
      reason: "GEMINI_API_KEY belum dikonfigurasi, melanjutkan mode radar lokal.",
    };
  }

  const startedAt = Date.now();

  if (startedAt < quotaBackoffUntil) {
    const waitSec = Math.ceil((quotaBackoffUntil - startedAt) / 1000);
    return {
      ok: false,
      fallback: true,
      reason: `Kuota AI sementara penuh, jeda otomatis ${waitSec} dtk (radar lokal tetap aktif).`,
    };
  }

  const { mimeType, data } = parseDataUrl(input.imageBase64);
  const cacheKey = buildArScanCacheKey({
    data,
    profile: input.profile,
    mode: input.mode,
    localHints: input.localHints,
  });
  const cached = readCache(cacheKey, startedAt);
  if (cached) {
    return {
      ok: true,
      data: cached.data,
      modelUsed: cached.modelUsed,
      cached: true,
    };
  }

  const ai = new GoogleGenAI({ apiKey });
  const prompt = buildPrompt(input.profile, input.mode, input.localHints);
  const models = getModelCandidates();

  let lastReason = "AI Auditor sedang sibuk, melanjutkan mode radar lokal.";
  let quotaHits = 0;
  let attempted = 0;

  for (const model of models) {
    const remaining = TOTAL_DEADLINE_MS - (Date.now() - startedAt);
    if (remaining < 1500) {
      lastReason = "Waktu respons AI habis, melanjutkan mode radar lokal.";
      break;
    }
    attempted += 1;

    try {
      const responsePromise = ai.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data,
                },
              },
            ],
          },
        ],
        config: {
          temperature: 0.2,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              status: {
                type: Type.STRING,
                enum: ["SAFE", "WARNING", "DANGER"],
              },
              label: { type: Type.STRING },
              voiceAlert: { type: Type.STRING },
              position: {
                type: Type.STRING,
                enum: ["left", "center", "right"],
              },
              barrierType: {
                type: Type.STRING,
                enum: [...AR_BARRIER_TYPES],
              },
              confidence: { type: Type.NUMBER },
            },
            required: [
              "status",
              "label",
              "voiceAlert",
              "position",
              "barrierType",
              "confidence",
            ],
          },
        },
      });

      const response = await withTimeout(
        responsePromise,
        Math.min(PER_MODEL_TIMEOUT_MS, remaining)
      );
      const rawText = response.text?.trim() ?? "";
      if (!rawText) {
        lastReason = "Respons AI kosong.";
        continue;
      }

      const parsedJson = JSON.parse(rawText) as unknown;
      const validated = arScanOutputSchema.safeParse(parsedJson);
      if (!validated.success) {
        lastReason = "Format respons AI tidak valid.";
        continue;
      }

      const sanitized = sanitizeArScanResult(validated.data, input.mode);
      writeCache(cacheKey, {
        at: Date.now(),
        data: sanitized,
        modelUsed: model,
      });
      return {
        ok: true,
        data: sanitized,
        modelUsed: model,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/429|quota|rate|resource_exhausted/i.test(msg)) {
        // Coba model cadangan berikutnya (tiap model punya kuota RPM sendiri)
        quotaHits += 1;
        lastReason = "Kuota AI sementara penuh (429), menggunakan radar lokal.";
        continue;
      }
      if (/timeout/i.test(msg)) {
        lastReason = "Waktu respons AI habis, melanjutkan mode radar lokal.";
        continue;
      }
      lastReason = "Layanan AI sementara tidak tersedia, melanjutkan radar lokal.";
    }
  }

  // Semua model kena 429 -> jeda global singkat agar tidak menghabiskan kuota dengan percobaan sia-sia
  if (attempted > 0 && quotaHits === attempted) {
    quotaBackoffUntil = Date.now() + QUOTA_BACKOFF_MS;
  }

  return {
    ok: false,
    fallback: true,
    reason: lastReason,
  };
}
