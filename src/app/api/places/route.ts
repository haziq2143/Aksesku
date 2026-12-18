import { NextRequest, NextResponse } from "next/server";
import { parsePlacesQuery } from "@/server/places/places-query-schema";
import { listPlaceMarkers } from "@/server/places/list-places";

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
    const markers = await listPlaceMarkers(parsed.data);

    return NextResponse.json({
      data: markers,
      meta: {
        profile: parsed.data.profile,
        count: markers.length,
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
