import { NextResponse } from "next/server";
import { IssueStatus, PlaceStatus } from "@prisma/client";
import { z } from "zod";
import {
  ISSUE_CATEGORY_BY_CODE,
  ISSUE_SEVERITY_BY_CODE,
} from "@/config/issues";
import {
  DEFAULT_PROFILE_API,
  PROFILE_API_TO_CODE,
  type ProfileApiCode,
} from "@/config/scoring";
import { prisma } from "@/lib/prisma";
import {
  evaluateAccessibilityChain,
  type RouteIssueNotice,
  type RouteStopInput,
} from "@/server/route/route-planner";

const requestSchema = z.object({
  stopIds: z
    .array(z.string().trim().min(1))
    .min(2, "Pilih minimal 2 fasilitas untuk membuat rencana rute.")
    .max(5, "Maksimal 5 titik tujuan dalam satu rute."),
  profile: z
    .enum(["wheelchair", "blind", "deaf", "elderly"])
    .optional()
    .default(DEFAULT_PROFILE_API),
});

type OsrmRouteResult = {
  coordinates: Array<[number, number]>; // [lat, lng]
  segmentDistancesMeters?: number[];
  routingMode: "osrm" | "direct";
};

async function fetchOsrmFootGeometry(
  stops: ReadonlyArray<{ lat: number; lng: number }>
): Promise<OsrmRouteResult> {
  const directCoords: Array<[number, number]> = stops.map((s) => [s.lat, s.lng]);
  const coordsParam = stops.map((s) => `${s.lng},${s.lat}`).join(";");
  const url = `https://router.project-osrm.org/route/v1/foot/${coordsParam}?overview=full&geometries=geojson`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    clearTimeout(timeoutId);
    if (!res.ok) {
      return { coordinates: directCoords, routingMode: "direct" };
    }

    const json = (await res.json()) as {
      code?: string;
      routes?: Array<{
        geometry?: { coordinates?: Array<[number, number]> };
        legs?: Array<{ distance?: number }>;
      }>;
    };

    const route = json.routes?.[0];
    const geoCoords = route?.geometry?.coordinates;
    if (json.code !== "Ok" || !geoCoords || geoCoords.length < 2) {
      return { coordinates: directCoords, routingMode: "direct" };
    }

    return {
      coordinates: geoCoords.map(([lng, lat]) => [lat, lng]),
      segmentDistancesMeters: route?.legs?.map((leg) =>
        Math.round(leg.distance ?? 0)
      ),
      routingMode: "osrm",
    };
  } catch {
    clearTimeout(timeoutId);
    return { coordinates: directCoords, routingMode: "direct" };
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as unknown;
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.issues[0]?.message ??
              "Parameter rute tidak valid.",
          },
        },
        { status: 422 }
      );
    }

    const { stopIds } = parsed.data;
    const profile: ProfileApiCode = parsed.data.profile;
    const profileCode = PROFILE_API_TO_CODE[profile];
    const now = new Date();

    const uniqueIds = Array.from(new Set(stopIds));
    const places = await prisma.place.findMany({
      where: {
        id: { in: uniqueIds },
        status: PlaceStatus.APPROVED,
      },
      select: {
        id: true,
        name: true,
        address: true,
        latitude: true,
        longitude: true,
        category: { select: { name: true } },
        scores: {
          where: { profile: { code: profileCode } },
          take: 1,
          select: {
            score: true,
            completeness: true,
            contributorCount: true,
          },
        },
        issueReports: {
          where: {
            status: IssueStatus.APPROVED,
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          },
          select: {
            id: true,
            category: true,
            severity: true,
            title: true,
            description: true,
          },
        },
      },
    });

    const placeById = new Map(places.map((p) => [p.id, p]));
    const orderedStops: RouteStopInput[] = [];
    for (const id of stopIds) {
      const p = placeById.get(id);
      if (!p) {
        return NextResponse.json(
          {
            error: {
              code: "NOT_FOUND",
              message: "Salah satu lokasi pada rute tidak ditemukan.",
            },
          },
          { status: 404 }
        );
      }

      orderedStops.push({
        id: p.id,
        name: p.name,
        categoryName: p.category.name,
        address: p.address,
        lat: p.latitude,
        lng: p.longitude,
        baseScore: p.scores[0]?.score ?? null,
        completeness: p.scores[0]?.completeness ?? 0,
        contributorCount: p.scores[0]?.contributorCount ?? 0,
        activeIssues: p.issueReports.map((iss) => {
          const cat = ISSUE_CATEGORY_BY_CODE[iss.category];
          const sev = ISSUE_SEVERITY_BY_CODE[iss.severity];
          return {
            id: iss.id,
            category: cat.apiCode,
            categoryLabel: cat.label,
            severity: iss.severity,
            severityLabel: sev.label,
            title: iss.title,
            description: iss.description,
          };
        }),
      });
    }

    // Bounding box + margin ~0.005 derajat (~550m) untuk memeriksa laporan hambatan koridor
    const lats = orderedStops.map((s) => s.lat);
    const lngs = orderedStops.map((s) => s.lng);
    const pad = 0.005;
    const minLat = Math.min(...lats) - pad;
    const maxLat = Math.max(...lats) + pad;
    const minLng = Math.min(...lngs) - pad;
    const maxLng = Math.max(...lngs) + pad;

    const corridorDbIssues = await prisma.issueReport.findMany({
      where: {
        status: IssueStatus.APPROVED,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        place: {
          status: PlaceStatus.APPROVED,
          latitude: { gte: minLat, lte: maxLat },
          longitude: { gte: minLng, lte: maxLng },
        },
      },
      select: {
        id: true,
        category: true,
        severity: true,
        title: true,
        description: true,
        place: {
          select: {
            id: true,
            name: true,
            latitude: true,
            longitude: true,
          },
        },
      },
    });

    const corridorCandidates: RouteIssueNotice[] = corridorDbIssues.map(
      (iss) => {
        const cat = ISSUE_CATEGORY_BY_CODE[iss.category];
        const sev = ISSUE_SEVERITY_BY_CODE[iss.severity];
        return {
          id: iss.id,
          placeId: iss.place.id,
          placeName: iss.place.name,
          category: cat.apiCode,
          categoryLabel: cat.label,
          severity: sev.apiCode,
          severityLabel: sev.label,
          title: iss.title,
          description: iss.description,
          lat: iss.place.latitude,
          lng: iss.place.longitude,
        };
      }
    );

    const geometry = await fetchOsrmFootGeometry(orderedStops);
    const evaluation = evaluateAccessibilityChain({
      profile,
      stops: orderedStops,
      corridorCandidates,
      segmentDistancesMeters: geometry.segmentDistancesMeters,
    });

    return NextResponse.json(
      {
        data: {
          ...evaluation,
          geometry: geometry.coordinates,
          routingMode: geometry.routingMode,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("POST /api/route-plan error:", error);
    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Gagal menghitung analisis rute aksesibilitas.",
        },
      },
      { status: 500 }
    );
  }
}
