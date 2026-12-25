import { describe, expect, it } from "vitest";
import {
  detectSafeImageMime,
  evaluateSubmissionAgainstAi,
  parseGeminiAuditResponse,
} from "@/server/ai/gemini-vision";

describe("AI Auto-Audit & Evidence Verification (Gemini Vision)", () => {
  it("memvalidasi magic bytes JPEG/PNG/WEBP dan menolak file palsu", () => {
    expect(
      detectSafeImageMime(
        new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])
      )
    ).toBe("image/jpeg");

    expect(
      detectSafeImageMime(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
      )
    ).toBe("image/png");

    expect(
      detectSafeImageMime(
        new Uint8Array([0x3c, 0x73, 0x76, 0x67, 0x20, 0, 0, 0, 0, 0, 0, 0])
      )
    ).toBeNull();
  });

  it("mem-parsing JSON respons Gemini dan menyaring kode kriteria tidak dikenal", () => {
    const raw = `\`\`\`json
    {
      "photo_quality": "clear",
      "quality_reason": "Pintu masuk dan anak tangga terlihat jelas.",
      "detected_summary": "Terlihat 4 anak tangga tanpa ramp landai maupun pegangan tangan.",
      "suggestions": [
        { "code": "A1", "value": "no", "confidence": 0.92, "reason": "Hanya terdapat tangga curam." },
        { "code": "A3", "value": "no", "confidence": 0.85, "reason": "Tidak ada handrail." },
        { "code": "Z99", "value": "yes", "confidence": 0.9, "reason": "Kode invalid" }
      ]
    }
    \`\`\``;

    const parsed = parseGeminiAuditResponse(raw, "gemini-2.5-flash");
    expect(parsed.photoQuality).toBe("clear");
    expect(parsed.suggestions.map((s) => s.code)).toEqual(["A1", "A3"]);
  });

  it("mem-parsing JSON meski disertai teks pengantar atau kapitalisasi nilai berbeda", () => {
    const raw = `Berikut hasil auditnya:
    {
      "photo_quality": "CLEAR",
      "quality_reason": null,
      "detected_summary": "${"A".repeat(600)}",
      "suggestions": [
        { "code": "a1", "value": "YES", "confidence": "0.88", "reason": null }
      ]
    }`;

    const parsed = parseGeminiAuditResponse(raw, "gemini-2.5-flash");
    expect(parsed.photoQuality).toBe("clear");
    expect(parsed.detectedSummary.length).toBeLessThanOrEqual(480);
    expect(parsed.suggestions[0]).toMatchObject({
      code: "A1",
      value: "yes",
      confidence: 0.88,
    });
  });

  it("menandai ketidaksesuaian jika jawaban kontributor bertolak belakang dengan bukti foto", () => {
    const report = evaluateSubmissionAgainstAi({
      photoQuality: "clear",
      detectedSummary: "Terlihat tangga batu tanpa ramp.",
      aiSuggestions: [
        { code: "A1", value: "no", reason: "Hanya ada tangga curam." },
        { code: "A2", value: "yes", reason: "Pintu kaca lebar." },
      ],
      submittedAnswers: {
        A1: "yes", // Mismatch!
        A2: "yes", // Match!
      },
    });

    expect(report.aiMatchScore).toBe(50);
    expect(report.aiMismatchFlags).toHaveLength(1);
    expect(report.aiMismatchFlags[0]).toContain("Ketidaksesuaian A1");
  });

  it("memberi penalti kecocokan jika foto buram atau tidak relevan", () => {
    const irrelevant = evaluateSubmissionAgainstAi({
      photoQuality: "irrelevant",
      qualityReason: "Foto menampilkan layar hitam / selfie.",
      detectedSummary: "Bukan area fasilitas publik.",
      aiSuggestions: [],
      submittedAnswers: { A1: "yes" },
    });

    expect(irrelevant.aiPhotoQuality).toBe("irrelevant");
    expect(irrelevant.aiMatchScore).toBeLessThanOrEqual(20);
    expect(irrelevant.aiMismatchFlags[0]).toContain("tidak relevan");
  });
});
