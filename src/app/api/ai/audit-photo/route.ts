import { NextResponse } from "next/server";
import { AuthError, requireUser } from "@/server/auth";
import {
  GeminiAuditError,
  analyzeAccessibilityPhotoWithGemini,
  detectSafeImageMime,
} from "@/server/ai/gemini-vision";
import { checkAiAuditRateLimit } from "@/server/submissions/rate-limit";

const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

export async function POST(request: Request) {
  try {
    const user = await requireUser();

    const rate = checkAiAuditRateLimit(user.id);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: {
            code: "RATE_LIMITED",
            message:
              "Batas analisis foto AI tercapai (maksimal 15 kali per jam). Silakan lanjutkan pengisian checklist secara manual atau coba lagi nanti.",
          },
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          error: {
            code: "AI_NOT_CONFIGURED",
            message:
              "Layanan analisis foto AI belum aktif di server ini. Silakan lanjutkan pengisian checklist secara manual.",
          },
        },
        { status: 503 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("image");
    const rawPlaceName = formData.get("placeName");
    const placeName =
      typeof rawPlaceName === "string" && rawPlaceName.trim().length > 0
        ? rawPlaceName.trim().slice(0, 150)
        : "Fasilitas Publik";

    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message:
              "Pilih file foto fasilitas (JPEG, PNG, atau WEBP) terlebih dahulu.",
          },
        },
        { status: 422 }
      );
    }

    if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Ukuran foto maksimal 4 MB.",
          },
        },
        { status: 422 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    const detectedMime = detectSafeImageMime(bytes);
    if (!detectedMime) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message:
              "Format gambar tidak valid. Gunakan foto asli berformat JPEG, PNG, atau WEBP.",
          },
        },
        { status: 422 }
      );
    }

    const result = await analyzeAccessibilityPhotoWithGemini({
      imageBytes: bytes,
      placeName,
      apiKey,
      model: process.env.GEMINI_MODEL,
    });

    return NextResponse.json({ data: result }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        {
          error: {
            code: error.code,
            message: error.message,
          },
        },
        { status: error.code === "UNAUTHORIZED" ? 401 : 403 }
      );
    }
    if (error instanceof GeminiAuditError) {
      return NextResponse.json(
        {
          error: {
            code: error.code,
            message: error.message,
          },
        },
        { status: error.httpStatus }
      );
    }
    console.error("POST /api/ai/audit-photo error:", error);
    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message:
            "Layanan analisis foto AI sedang sibuk atau tidak merespons. Silakan lanjutkan pengisian checklist secara manual.",
        },
      },
      { status: 500 }
    );
  }
}
