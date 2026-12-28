import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TTS_CACHE_MAX = 80;
const TTS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 jam
const ttsCache = new Map<string, { buf: ArrayBuffer; at: number }>();

function getCachedAudio(key: string): ArrayBuffer | null {
  const hit = ttsCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > TTS_CACHE_TTL_MS) {
    ttsCache.delete(key);
    return null;
  }
  // Pindahkan ke belakang (LRU refresh)
  ttsCache.delete(key);
  ttsCache.set(key, hit);
  return hit.buf;
}

function setCachedAudio(key: string, buf: ArrayBuffer): void {
  ttsCache.set(key, { buf, at: Date.now() });
  if (ttsCache.size > TTS_CACHE_MAX) {
    const oldest = ttsCache.keys().next().value;
    if (oldest !== undefined) ttsCache.delete(oldest);
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const raw = (searchParams.get("q") ?? "").replace(/\s+/g, " ").trim();

  if (!raw) {
    return NextResponse.json(
      { error: "Parameter teks (q) kosong." },
      { status: 400 }
    );
  }

  const text = raw.slice(0, 200);
  const cacheKey = text.toLowerCase();
  const cached = getCachedAudio(cacheKey);
  if (cached) {
    return new NextResponse(cached, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control":
          "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
        "X-TTS-Cache": "HIT",
      },
    });
  }

  const upstreamUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=id&q=${encodeURIComponent(
    text
  )}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(upstreamUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0",
        Referer: "https://translate.google.com/",
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return NextResponse.json(
        { error: "Layanan suara Indonesia sementara sibuk." },
        { status: 502 }
      );
    }

    const audioBuffer = await res.arrayBuffer();
    setCachedAudio(cacheKey, audioBuffer);
    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control":
          "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
        "X-TTS-Cache": "MISS",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal mengambil audio suara Indonesia." },
      { status: 502 }
    );
  }
}
