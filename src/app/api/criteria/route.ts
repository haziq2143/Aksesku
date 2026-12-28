import { NextResponse } from "next/server";
import { ANSWER_API_VALUES, CRITERION_CATEGORIES } from "@/config/scoring";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const criteria = await prisma.criterion.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        code: true,
        categoryCode: true,
        categoryName: true,
        label: true,
        helpText: true,
        baseWeight: true,
      },
    });

    const grouped = CRITERION_CATEGORIES.map((category) => ({
      code: category.code,
      name: category.name,
      items: criteria
        .filter((item) => item.categoryCode === category.code)
        .map((item) => ({
          id: item.id,
          code: item.code,
          label: item.label,
          help_text: item.helpText,
          base_weight: item.baseWeight,
        })),
    }));

    return NextResponse.json(
      {
        categories: grouped,
        answers: ANSWER_API_VALUES,
      },
      {
        headers: {
          "Cache-Control":
            "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400",
        },
      }
    );
  } catch (error) {
    console.error("GET /api/criteria error:", error);
    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Gagal memuat daftar kriteria checklist.",
        },
      },
      { status: 500 }
    );
  }
}
