import { PlaceStatus, SubmissionStatus } from "@prisma/client";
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

export type ModerationQueueData = {
  stats: {
    places_approved: number;
    places_pending: number;
    submissions_pending: number;
  };
  submissions: ModerationSubmissionItem[];
  places: ModerationPlaceItem[];
};

/**
 * Mengambil antrean moderasi ADMIN (kontribusi PENDING & pengajuan lokasi PENDING,
 * urut terlama dulu). Wajib dipanggil oleh ADMIN.
 */
export async function getModerationQueue(): Promise<ModerationQueueData> {
  await requireRole("ADMIN");

  const [approvedPlaces, pendingPlaces, pendingSubmissions] = await Promise.all([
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

  return {
    stats: {
      places_approved: approvedPlaces.length,
      places_pending: pendingPlaces.length,
      submissions_pending: pendingSubmissions.length,
    },
    submissions: pendingSubmissions.map((sub) => {
      const currentConsensusMap = consensusByPlaceId.get(sub.placeId) ?? {};
      return {
        id: sub.id,
        status: "pending",
        notes: sub.notes,
        created_at: sub.createdAt.toISOString(),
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
  };
}
