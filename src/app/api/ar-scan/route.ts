import { NextResponse } from "next/server";
import {
  analyzeArFrameWithGemini,
  arScanRequestSchema,
} from "@/server/ai/ar-scanner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { fallback: true, reason: "Payload JSON tidak valid." },
      { status: 200 }
    );
  }

  const parsed = arScanRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        fallback: true,
        reason: "Data gambar atau parameter profil tidak valid.",
      },
      { status: 200 }
    );
  }

  const result = await analyzeArFrameWithGemini(parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      {
        fallback: true,
        reason: result.reason,
      },
      { status: 200 }
    );
  }

  return NextResponse.json(
    {
      fallback: false,
      cached: result.cached ?? false,
      modelUsed: result.modelUsed,
      data: result.data,
    },
    { status: 200 }
  );
}
