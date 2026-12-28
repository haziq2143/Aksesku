import { NextRequest, NextResponse } from "next/server";
import { parsePlacesQuery } from "@/server/places/places-query-schema";
import { getPlacesResponse } from "@/server/places/list-places";

export async function GET(request: NextRequest) {
  const parsed = parsePlacesQuery(request.nextUrl.searchParams);

  if (!parsed.ok) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Periksa kembali parameter pencarian.",
          details: parsed.fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const result = await getPlacesResponse(parsed.data);
    return NextResponse.json(result, {
      headers: {
        "Cache-Control":
          "public, max-age=30, s-maxage=300, stale-while-revalidate=1800",
      },
    });
  } catch (error) {
    console.error("GET /api/places error:", error);
    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Gagal memuat daftar tempat. Silakan coba lagi.",
        },
      },
      { status: 500 }
    );
  }
}
