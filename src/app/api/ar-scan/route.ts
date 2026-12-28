import { NextResponse } from "next/server";
import {
  analyzeArFrameWithGemini,
  arScanRequestSchema,
} from "@/server/ai/ar-scanner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AR_WINDOW_MS = 60 * 1000;
const AR_MAX_REQUESTS_PER_MIN = 30;
const arBuckets = new Map<string, number[]>();

function checkArRateLimit(ipKey: string, nowMs = Date.now()): boolean {
  const cutoff = nowMs - AR_WINDOW_MS;
  const recent = (arBuckets.get(ipKey) ?? []).filter((ts) => ts > cutoff);
  if (recent.length >= AR_MAX_REQUESTS_PER_MIN) {
    arBuckets.set(ipKey, recent);
    return false;
  }
  recent.push(nowMs);
  arBuckets.set(ipKey, recent);
  if (arBuckets.size > 1000) {
    for (const [key, timestamps] of arBuckets) {
      const pruned = timestamps.filter((ts) => ts > cutoff);
      if (pruned.length === 0) arBuckets.delete(key);
      else arBuckets.set(key, pruned);
    }
  }
  return true;
}

export async function POST(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for") ?? "";
  const ipKey = forwardedFor.split(",")[0]?.trim() || "local";
  if (!checkArRateLimit(ipKey)) {
    return NextResponse.json(
      {
        fallback: true,
        reason:
          "Terlalu banyak pemindaian dalam waktu singkat. Mode radar lokal tetap berjalan.",
      },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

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
