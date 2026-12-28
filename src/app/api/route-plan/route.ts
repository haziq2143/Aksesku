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

const USER_ORIGIN_ID = "__user_origin__";

const requestSchema = z
  .object({
    stopIds: z
      .array(z.string().trim().min(1))
      .min(1, "Pilih minimal 1 tujuan fasilitas.")
      .max(5, "Maksimal 5 titik tujuan dalam satu rute."),
    origin: z
      .object({
        lat: z.number().finite().min(-90).max(90),
        lng: z.number().finite().min(-180).max(180),
        label: z.string().trim().min(1).max(80).optional(),
      })
      .refine((o) => !(o.lat === 0 && o.lng === 0), {
        message: "Koordinat lokasi GPS tidak valid.",
      })
      .optional(),
    profile: z
      .enum(["wheelchair", "blind", "deaf", "elderly"])
      .optional()
      .default(DEFAULT_PROFILE_API),
  })
  .superRefine((data, ctx) => {
    if (!data.origin && data.stopIds.length < 2) {
      ctx.addIssue({
        code: "custom",
        path: ["stopIds"],
        message: "Pilih minimal 2 fasilitas untuk membuat rencana rute.",
      });
    }
    if (data.origin && data.stopIds.length > 4) {
      ctx.addIssue({
        code: "custom",
        path: ["stopIds"],
        message: "Maksimal 4 tujuan fasilitas jika memakai titik awal GPS.",
      });
    }
  });

type RouteGeometryOption = {
  id: string;
  label: string;
  kind: "primary" | "alternative";
  coordinates: Array<[number, number]>; // [lat, lng]
  segmentDistancesMeters?: number[];
  totalDistanceMeters: number;
  estimatedWalkMinutes: number;
  routingMode: "osrm" | "direct";
};

function approxRouteDistanceMeters(coords: ReadonlyArray<[number, number]>): number {
  let total = 0;
  for (let i = 1; i < coords.length; i += 1) {
    const [lat1, lng1] = coords[i - 1];
    const [lat2, lng2] = coords[i];
    const meanLatRad = (((lat1 + lat2) / 2) * Math.PI) / 180;
    const dx = (lng2 - lng1) * 111_320 * Math.cos(meanLatRad);
    const dy = (lat2 - lat1) * 111_132;
    total += Math.hypot(dx, dy);
  }
  return Math.round(total);
}

async function fetchOsrmFootOptions(
  stops: ReadonlyArray<{ lat: number; lng: number }>
): Promise<RouteGeometryOption[]> {
  const directCoords: Array<[number, number]> = stops.map((s) => [s.lat, s.lng]);
  const directDistance = approxRouteDistanceMeters(directCoords);
  const directOption: RouteGeometryOption = {
    id: "primary",
    label: "Rute Utama",
    kind: "primary",
    coordinates: directCoords,
    totalDistanceMeters: directDistance,
    estimatedWalkMinutes: Math.max(1, Math.round(directDistance / 60)),
    routingMode: "direct",
  };

  const coordsParam = stops.map((s) => `${s.lng},${s.lat}`).join(";");
  const url = `https://router.project-osrm.org/route/v1/foot/${coordsParam}?overview=full&geometries=geojson&alternatives=true&steps=false`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    clearTimeout(timeoutId);
    if (!res.ok) {
      return [directOption];
    }

    const json = (await res.json()) as {
      code?: string;
      routes?: Array<{
        distance?: number;
        geometry?: { coordinates?: Array<[number, number]> };
        legs?: Array<{ distance?: number }>;
      }>;
    };

    if (json.code !== "Ok" || !json.routes || json.routes.length === 0) {
      return [directOption];
    }

    const options: RouteGeometryOption[] = [];
    json.routes.slice(0, 3).forEach((route, idx) => {
      const geoCoords = route.geometry?.coordinates;
      if (!geoCoords || geoCoords.length < 2) return;
      const latLngCoords: Array<[number, number]> = geoCoords.map(([lng, lat]) => [
        lat,
        lng,
      ]);
      const segDists = route.legs?.map((leg) => Math.round(leg.distance ?? 0));
      const totalDist =
        typeof route.distance === "number" && route.distance > 0
          ? Math.round(route.distance)
          : segDists
            ? segDists.reduce((acc, d) => acc + d, 0)
            : approxRouteDistanceMeters(latLngCoords);

      options.push({
        id: idx === 0 ? "primary" : `alt-${idx}`,
        label: idx === 0 ? "Rute Utama" : `Rute Alternatif ${idx}`,
        kind: idx === 0 ? "primary" : "alternative",
        coordinates: latLngCoords,
        segmentDistancesMeters: segDists,
        totalDistanceMeters: totalDist,
        estimatedWalkMinutes: Math.max(1, Math.round(totalDist / 60)),
        routingMode: "osrm",
      });
    });

    return options.length > 0 ? options : [directOption];
  } catch {
    clearTimeout(timeoutId);
    return [directOption];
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

    const { stopIds, origin } = parsed.data;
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
    if (origin) {
      orderedStops.push({
        id: USER_ORIGIN_ID,
        name: origin.label ?? "Lokasi saya (GPS)",
        categoryName: "Titik awal GPS",
        address: null,
        lat: origin.lat,
        lng: origin.lng,
        baseScore: null,
        completeness: 0,
        contributorCount: 0,
        isOrigin: true,
        activeIssues: [],
      });
    }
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

    const [corridorDbIssues, routeGeometries] = await Promise.all([
      prisma.issueReport.findMany({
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
      }),
      fetchOsrmFootOptions(orderedStops),
    ]);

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

    const primaryGeom = routeGeometries[0];
    const evaluation = evaluateAccessibilityChain({
      profile,
      stops: orderedStops,
      corridorCandidates,
      segmentDistancesMeters: primaryGeom.segmentDistancesMeters,
    });

    // Evaluasi kondisi hambatan koridor untuk masing-masing opsi rute (utama vs alternatif)
    const routeOptions = routeGeometries.map((opt) => {
      const optEval = evaluateAccessibilityChain({
        profile,
        stops: orderedStops,
        corridorCandidates,
        segmentDistancesMeters: opt.segmentDistancesMeters,
      });
      const hasBarrier = optEval.segments.some((s) => s.status === "barrier");
      const hasCaution = optEval.segments.some((s) => s.status === "caution");
      const condition: "clear" | "caution" | "barrier" = hasBarrier
        ? "barrier"
        : hasCaution
          ? "caution"
          : "clear";
      const conditionLabel =
        condition === "barrier"
          ? "Ada hambatan"
          : condition === "caution"
            ? "Perlu hati-hati"
            : "Jalur lancar";

      return {
        id: opt.id,
        label: opt.label,
        kind: opt.kind,
        geometry: opt.coordinates,
        routingMode: opt.routingMode,
        totalDistanceMeters: opt.totalDistanceMeters,
        totalWalkMinutes: opt.estimatedWalkMinutes,
        condition,
        conditionLabel,
        alertCount: optEval.corridorAlerts.length,
        segments: optEval.segments,
      };
    });

    return NextResponse.json(
      {
        data: {
          ...evaluation,
          geometry: primaryGeom.coordinates,
          routingMode: primaryGeom.routingMode,
          routeOptions,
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
