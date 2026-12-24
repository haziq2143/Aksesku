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

export type ModerationQueueData = {
  stats: {
    places_approved: number;
    places_pending: number;
    submissions_pending: number;
    issues_pending: number;
    issues_active: number;
  };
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
  ] = await Promise.all([
    prisma.place.findMany({
      where: { status: PlaceStatus.APPROVED },
      select: {
        id: true,
        name: true,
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

  return {
    stats: {
      places_approved: approvedPlaces.length,
      places_pending: pendingPlaces.length,
      submissions_pending: pendingSubmissions.length,
      issues_pending: pendingIssues.length,
      issues_active: activeIssues.length,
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
