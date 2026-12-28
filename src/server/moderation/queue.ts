import { IssueStatus, PlaceStatus, SubmissionStatus } from "@prisma/client";
import {
  ISSUE_CATEGORY_BY_CODE,
  ISSUE_SEVERITY_BY_CODE,
  type IssueCategoryApiCode,
  type IssueSeverityApiCode,
} from "@/config/issues";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/server/auth";
import {
  calculatePlaceScores,
  type ScoringSubmissionInput,
} from "@/server/score/ScoreService";
import {
  DUPLICATE_PROXIMITY_METERS,
  haversineDistanceMeters,
} from "./geo";

export type ModerationSubmissionItem = {
  id: string;
  status: "pending";
  notes: string | null;
  created_at: string;
  ai_audit: {
    summary: string;
    photo_quality: string | null;
    match_score: number | null;
    mismatch_flags: string[];
  } | null;
  place: {
    id: string;
    name: string;
    category_name: string;
  };
  user: {
    id: string;
    name: string;
  };
  answers: Array<{
    criterion_code: string;
    criterion_label: string;
    value: "yes" | "partial" | "no" | "unknown";
    current_consensus: number | null;
  }>;
};

export type ModerationPlaceItem = {
  id: string;
  name: string;
  category_name: string;
  address: string | null;
  lat: number;
  lng: number;
  source: "seed" | "osm" | "field";
  status: "pending";
  created_at: string;
  created_by: { id: string; name: string } | null;
  nearby_approved_places: Array<{
    id: string;
    name: string;
    distance_meters: number;
  }>;
};

export type ModerationIssueItem = {
  id: string;
  category: IssueCategoryApiCode;
  category_label: string;
  severity: IssueSeverityApiCode;
  severity_label: string;
  title: string;
  description: string;
  status: "pending" | "approved";
  is_temporary: boolean;
  duration_hours: number | null;
  expires_at: string | null;
  photo_url: string | null;
  created_at: string;
  place: {
    id: string;
    name: string;
    category_name: string;
  };
  user: {
    id: string;
    name: string;
  };
};

export type MacroBlindSpotAnalytics = {
  total_approved_places: number;
  rated_places: number;
  unrated_places: number;
  low_score_places: number;
  blind_spot_percent: number;
  category_gaps: Array<{
    category_name: string;
    total: number;
    rated: number;
    blind_spot_count: number;
    blind_spot_percent: number;
  }>;
};

export type ModerationQueueData = {
  stats: {
    places_approved: number;
    places_pending: number;
    submissions_pending: number;
    issues_pending: number;
    issues_active: number;
  };
  macro_analytics: MacroBlindSpotAnalytics;
  submissions: ModerationSubmissionItem[];
  places: ModerationPlaceItem[];
  issues: ModerationIssueItem[];
  active_issues: ModerationIssueItem[];
};

/**
 * Mengambil antrean moderasi ADMIN (kontribusi PENDING & pengajuan lokasi PENDING,
 * urut terlama dulu). Wajib dipanggil oleh ADMIN.
 */
export async function getModerationQueue(): Promise<ModerationQueueData> {
  await requireRole("ADMIN");

  const now = new Date();
  const [
    pendingPlaces,
    pendingSubmissions,
    pendingIssues,
    activeIssues,
    categoryRows,
  ] = await Promise.all([
    prisma.place.findMany({
      where: { status: PlaceStatus.PENDING },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        address: true,
        latitude: true,
        longitude: true,
        source: true,
        createdAt: true,
        category: { select: { name: true } },
        createdBy: { select: { id: true, name: true } },
      },
    }),
    prisma.submission.findMany({
      where: { status: SubmissionStatus.PENDING },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        notes: true,
        aiAuditSummary: true,
        aiPhotoQuality: true,
        aiMatchScore: true,
        aiMismatchFlags: true,
        createdAt: true,
        placeId: true,
        place: {
          select: {
            id: true,
            name: true,
            category: { select: { name: true } },
          },
        },
        user: {
          select: {
            id: true,
            name: true,
          },
        },
        answers: {
          orderBy: {
            criterion: { sortOrder: "asc" },
          },
          select: {
            value: true,
            criterion: {
              select: {
                code: true,
                label: true,
              },
            },
          },
        },
      },
    }),
    prisma.issueReport.findMany({
      where: { status: IssueStatus.PENDING },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        category: true,
        severity: true,
        title: true,
        description: true,
        status: true,
        isTemporary: true,
        durationHours: true,
        expiresAt: true,
        createdAt: true,
        place: {
          select: {
            id: true,
            name: true,
            category: { select: { name: true } },
          },
        },
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    }),
    prisma.issueReport.findMany({
      where: {
        status: IssueStatus.APPROVED,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        category: true,
        severity: true,
        title: true,
        description: true,
        status: true,
        isTemporary: true,
        durationHours: true,
        expiresAt: true,
        createdAt: true,
        place: {
          select: {
            id: true,
            name: true,
            category: { select: { name: true } },
          },
        },
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    }),
    prisma.$queryRaw<
      Array<{
        category_name: string;
        total: bigint;
        rated: bigint;
        low_score: bigint;
        blind_spot: bigint;
      }>
    >`
      WITH place_flags AS (
        SELECT
          p."id",
          p."categoryId",
          BOOL_OR(ps."score" IS NOT NULL) AS is_rated,
          BOOL_OR(ps."score" IS NOT NULL AND ps."score" < 60) AS is_low_score
        FROM "Place" p
        LEFT JOIN "PlaceScore" ps ON ps."placeId" = p."id"
        WHERE p."status" = 'APPROVED'
        GROUP BY p."id", p."categoryId"
      )
      SELECT
        COALESCE(c."name", 'Lainnya') AS category_name,
        COUNT(*)::bigint AS total,
        COUNT(*) FILTER (WHERE pf.is_rated)::bigint AS rated,
        COUNT(*) FILTER (WHERE pf.is_low_score)::bigint AS low_score,
        COUNT(*) FILTER (WHERE NOT pf.is_rated OR pf.is_low_score)::bigint AS blind_spot
      FROM place_flags pf
      LEFT JOIN "PlaceCategory" c ON c."id" = pf."categoryId"
      GROUP BY COALESCE(c."name", 'Lainnya')
    `,
  ]);

  // Ambil kandidat duplikat hanya di bounding box kecil sekitar pendingPlaces
  // agar tetap cepat dan hemat memori pada ratusan ribu lokasi OSM.
  const DUP_PAD_DEG = Math.max(0.003, DUPLICATE_PROXIMITY_METERS / 111_000 + 0.001);
  const nearbyCandidates =
    pendingPlaces.length > 0
      ? await prisma.place.findMany({
          where: {
            status: PlaceStatus.APPROVED,
            OR: pendingPlaces.map((place) => ({
              latitude: {
                gte: place.latitude - DUP_PAD_DEG,
                lte: place.latitude + DUP_PAD_DEG,
              },
              longitude: {
                gte: place.longitude - DUP_PAD_DEG,
                lte: place.longitude + DUP_PAD_DEG,
              },
            })),
          },
          take: Math.min(500, pendingPlaces.length * 50),
          select: {
            id: true,
            name: true,
            latitude: true,
            longitude: true,
          },
        })
      : [];

  // Ambil kontribusi APPROVED eksisting untuk lokasi-lokasi di antrean agar admin
  // bisa membandingkan jawaban baru dengan nilai konsensus saat ini.
  const placeIdsInQueue = Array.from(
    new Set(pendingSubmissions.map((s) => s.placeId))
  );

  const consensusByPlaceId = new Map<string, Record<string, number>>();
  if (placeIdsInQueue.length > 0) {
    const existingApproved = await prisma.submission.findMany({
      where: {
        placeId: { in: placeIdsInQueue },
        status: SubmissionStatus.APPROVED,
      },
      select: {
        id: true,
        placeId: true,
        userId: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        user: { select: { role: true, trustLevel: true } },
        answers: {
          select: {
            value: true,
            criterion: { select: { code: true } },
          },
        },
      },
    });

    const grouped = new Map<string, ScoringSubmissionInput[]>();
    for (const sub of existingApproved) {
      const list = grouped.get(sub.placeId) ?? [];
      list.push({
        id: sub.id,
        userId: sub.userId,
        status: sub.status,
        createdAt: sub.createdAt,
        updatedAt: sub.updatedAt,
        userRole: sub.user.role,
        userTrustLevel: sub.user.trustLevel,
        answers: sub.answers.map((a) => ({
          criterionCode: a.criterion.code,
          value: a.value,
        })),
      });
      grouped.set(sub.placeId, list);
    }

    for (const [pid, subs] of grouped.entries()) {
      consensusByPlaceId.set(pid, calculatePlaceScores(subs).itemConsensus);
    }
  }

  const allIssueIds = [
    ...pendingIssues.map((i) => i.id),
    ...activeIssues.map((i) => i.id),
  ];
  const issuePhotoIds =
    allIssueIds.length > 0
      ? new Set(
          (
            await prisma.issueReport.findMany({
              where: { id: { in: allIssueIds }, photoDataUrl: { not: null } },
              select: { id: true },
            })
          ).map((r) => r.id)
        )
      : new Set<string>();

  const mapIssueItem = (
    item: (typeof pendingIssues)[number]
  ): ModerationIssueItem => {
    const catMeta = ISSUE_CATEGORY_BY_CODE[item.category];
    const sevMeta = ISSUE_SEVERITY_BY_CODE[item.severity];
    return {
      id: item.id,
      category: catMeta.apiCode,
      category_label: catMeta.label,
      severity: sevMeta.apiCode,
      severity_label: sevMeta.label,
      title: item.title,
      description: item.description,
      status: item.status === IssueStatus.APPROVED ? "approved" : "pending",
      is_temporary: item.isTemporary,
      duration_hours: item.durationHours,
      expires_at: item.expiresAt ? item.expiresAt.toISOString() : null,
      photo_url: issuePhotoIds.has(item.id)
        ? `/api/issues/${item.id}/photo`
        : null,
      created_at: item.createdAt.toISOString(),
      place: {
        id: item.place.id,
        name: item.place.name,
        category_name: item.place.category.name,
      },
      user: {
        id: item.user.id,
        name: item.user.name,
      },
    };
  };

  let totalApproved = 0;
  let ratedPlaces = 0;
  let lowScorePlaces = 0;
  const categoryGapsAll = categoryRows.map((row) => {
    const total = Number(row.total);
    const rated = Number(row.rated);
    const lowScore = Number(row.low_score);
    const blindSpot = Number(row.blind_spot);
    totalApproved += total;
    ratedPlaces += rated;
    lowScorePlaces += lowScore;
    return {
      category_name: row.category_name,
      total,
      rated,
      blind_spot_count: blindSpot,
      blind_spot_percent: total > 0 ? Math.round((blindSpot / total) * 100) : 0,
    };
  });

  const unratedPlaces = Math.max(0, totalApproved - ratedPlaces);
  const blindSpotPercent =
    totalApproved > 0
      ? Math.round(((unratedPlaces + lowScorePlaces) / totalApproved) * 100)
      : 0;

  const categoryGaps = categoryGapsAll
    .sort((a, b) => b.blind_spot_count - a.blind_spot_count)
    .slice(0, 4);

  return {
    stats: {
      places_approved: totalApproved,
      places_pending: pendingPlaces.length,
      submissions_pending: pendingSubmissions.length,
      issues_pending: pendingIssues.length,
      issues_active: activeIssues.length,
    },
    macro_analytics: {
      total_approved_places: totalApproved,
      rated_places: ratedPlaces,
      unrated_places: unratedPlaces,
      low_score_places: lowScorePlaces,
      blind_spot_percent: blindSpotPercent,
      category_gaps: categoryGaps,
    },
    submissions: pendingSubmissions.map((sub) => {
      const currentConsensusMap = consensusByPlaceId.get(sub.placeId) ?? {};
      const mismatchList = Array.isArray(sub.aiMismatchFlags)
        ? sub.aiMismatchFlags.filter((v): v is string => typeof v === "string")
        : [];
      return {
        id: sub.id,
        status: "pending",
        notes: sub.notes,
        created_at: sub.createdAt.toISOString(),
        ai_audit: sub.aiAuditSummary
          ? {
              summary: sub.aiAuditSummary,
              photo_quality: sub.aiPhotoQuality,
              match_score: sub.aiMatchScore,
              mismatch_flags: mismatchList,
            }
          : null,
        place: {
          id: sub.place.id,
          name: sub.place.name,
          category_name: sub.place.category.name,
        },
        user: {
          id: sub.user.id,
          name: sub.user.name,
        },
        answers: sub.answers.map((ans) => {
          const currentVal = currentConsensusMap[ans.criterion.code];
          return {
            criterion_code: ans.criterion.code,
            criterion_label: ans.criterion.label,
            value: ans.value.toLowerCase() as "yes" | "partial" | "no" | "unknown",
            current_consensus:
              currentVal === undefined
                ? null
                : Math.round(currentVal * 100) / 100,
          };
        }),
      };
    }),
    places: pendingPlaces.map((place) => {
      const nearby = nearbyCandidates
        .map((existing) => ({
          id: existing.id,
          name: existing.name,
          distance_meters: haversineDistanceMeters(
            place.latitude,
            place.longitude,
            existing.latitude,
            existing.longitude
          ),
        }))
        .filter((item) => item.distance_meters <= DUPLICATE_PROXIMITY_METERS)
        .sort((a, b) => a.distance_meters - b.distance_meters);

      return {
        id: place.id,
        name: place.name,
        category_name: place.category.name,
        address: place.address,
        lat: place.latitude,
        lng: place.longitude,
        source: place.source.toLowerCase() as "seed" | "osm" | "field",
        status: "pending",
        created_at: place.createdAt.toISOString(),
        created_by: place.createdBy
          ? { id: place.createdBy.id, name: place.createdBy.name }
          : null,
        nearby_approved_places: nearby,
      };
    }),
    issues: pendingIssues.map(mapIssueItem),
    active_issues: activeIssues.map(mapIssueItem),
  };
}
