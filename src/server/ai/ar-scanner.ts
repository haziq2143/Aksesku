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

function buildPrompt(profile: ProfileApiCode, mode: ArScanMode): string {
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

export async function analyzeArFrameWithGemini(input: {
  imageBase64: string;
  profile: ProfileApiCode;
  mode: ArScanMode;
}): Promise<
  | { ok: true; data: ArScanResult; modelUsed: string }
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

  const { mimeType, data } = parseDataUrl(input.imageBase64);
  const ai = new GoogleGenAI({ apiKey });
  const prompt = buildPrompt(input.profile, input.mode);
  const models = getModelCandidates();

  let lastReason = "AI Auditor sedang sibuk, melanjutkan mode radar lokal.";

  for (const model of models) {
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

      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("TIMEOUT")), 12_000);
      });

      const response = await Promise.race([responsePromise, timeoutPromise]);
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

      return {
        ok: true,
        data: sanitizeArScanResult(validated.data, input.mode),
        modelUsed: model,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/429|quota|rate|resource_exhausted/i.test(msg)) {
        // Coba model cadangan berikutnya (tiap model punya kuota RPM sendiri)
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

  return {
    ok: false,
    fallback: true,
    reason: lastReason,
  };
}
