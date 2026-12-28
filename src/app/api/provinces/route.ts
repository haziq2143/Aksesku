import { PlaceStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { PROVINCE_BY_SLUG } from "@/config/provinces";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const groups = await prisma.place.groupBy({
      by: ["provinceSlug"],
      where: {
        status: PlaceStatus.APPROVED,
        provinceSlug: { not: null },
      },
      _count: { _all: true },
    });

    const data = groups
      .filter((g): g is typeof g & { provinceSlug: string } =>
        Boolean(g.provinceSlug)
      )
      .map((g) => {
        const meta = PROVINCE_BY_SLUG.get(g.provinceSlug);
        return {
          slug: g.provinceSlug,
          name:
            meta?.name ??
            g.provinceSlug
              .split("-")
              .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
              .join(" "),
          count: g._count._all,
          bbox: meta?.bbox ?? null,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "id"));

    return NextResponse.json(
      { data },
      {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      }
    );
  } catch (error) {
    console.error("GET /api/provinces error:", error);
    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Gagal memuat daftar provinsi.",
        },
      },
      { status: 500 }
    );
  }
}
