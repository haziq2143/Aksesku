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
    approvedPlaces,
    pendingPlaces,
    pendingSubmissions,
    pendingIssues,
    activeIssues,
    categories,
    ratedCountsByPlace,
    lowScorePlaceCount,
  ] = await Promise.all([
    prisma.place.findMany({
      where: { status: PlaceStatus.APPROVED },
      select: {
        id: true,
        name: true,
        categoryId: true,
        latitude: true,
        longitude: true,
      },
    }),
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
        photoDataUrl: true,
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
        photoDataUrl: true,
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
    prisma.placeCategory.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
    }),
    prisma.placeScore.findMany({
      where: {
        score: { not: null },
        place: { status: PlaceStatus.APPROVED },
      },
      distinct: ["placeId"],
      select: { placeId: true },
    }),
    prisma.placeScore.findMany({
      where: {
        score: { lt: 60 },
        place: { status: PlaceStatus.APPROVED },
      },
      distinct: ["placeId"],
      select: { placeId: true },
    }),
  ]);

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
      photo_url: item.photoDataUrl,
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

  const ratedPlaceIds = new Set(ratedCountsByPlace.map((r) => r.placeId));
  const lowScorePlaceIds = new Set(lowScorePlaceCount.map((r) => r.placeId));
  const catNameById = new Map(categories.map((c) => [c.id, c.name]));
  const catAgg = new Map<
    string,
    { total: number; rated: number; blindSpot: number }
  >();

  for (const p of approvedPlaces) {
    const name = catNameById.get(p.categoryId) ?? "Lainnya";
    const entry = catAgg.get(name) ?? { total: 0, rated: 0, blindSpot: 0 };
    entry.total += 1;
    const isRated = ratedPlaceIds.has(p.id);
    if (isRated) {
      entry.rated += 1;
    }
    if (!isRated || lowScorePlaceIds.has(p.id)) {
      entry.blindSpot += 1;
    }
    catAgg.set(name, entry);
  }

  const totalApproved = approvedPlaces.length;
  const ratedPlaces = ratedPlaceIds.size;
  const unratedPlaces = Math.max(0, totalApproved - ratedPlaces);
  const lowScorePlaces = lowScorePlaceIds.size;
  const blindSpotPercent =
    totalApproved > 0
      ? Math.round(((unratedPlaces + lowScorePlaces) / totalApproved) * 100)
      : 0;

  const categoryGaps = Array.from(catAgg.entries())
    .map(([category_name, v]) => ({
      category_name,
      total: v.total,
      rated: v.rated,
      blind_spot_count: v.blindSpot,
      blind_spot_percent:
        v.total > 0 ? Math.round((v.blindSpot / v.total) * 100) : 0,
    }))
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
      const nearby = approvedPlaces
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
