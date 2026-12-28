import { PlaceStatus } from "@prisma/client";
import {
  DEFAULT_PROFILE_API,
  PROFILE_API_TO_CODE,
  getScoreLabel,
  roundScore,
  type ProfileApiCode,
} from "@/config/scoring";
import { prisma } from "@/lib/prisma";
import {
  RoutePlannerClient,
  type RouteCandidatePlace,
} from "@/components/route/RoutePlannerClient";

type RoutePageProps = {
  searchParams: Promise<{ profile?: string; add?: string }>;
};

const VALID_PROFILES = new Set(["wheelchair", "blind", "deaf", "elderly"]);

function normalizeProfile(raw?: string): ProfileApiCode {
  const cleaned = (raw ?? "").trim().toLowerCase();
  return VALID_PROFILES.has(cleaned)
    ? (cleaned as ProfileApiCode)
    : DEFAULT_PROFILE_API;
}

export default async function RoutePlannerPage({
  searchParams,
}: RoutePageProps) {
  const { profile: rawProfile, add: addPlaceId } = await searchParams;
  const profile = normalizeProfile(rawProfile);
  const profileCode = PROFILE_API_TO_CODE[profile];

  // Pisahkan query agar PostgreSQL memakai index masing-masing (menghindari OR scan 175k+ baris).
  const candidateSelect = {
    id: true,
    name: true,
    latitude: true,
    longitude: true,
    category: { select: { name: true } },
    scores: {
      where: { profile: { code: profileCode } },
      take: 1,
      select: { score: true },
    },
  } as const;

  const [scoredDb, cilegonDb, initialAddPlace] = await Promise.all([
    prisma.placeScore.findMany({
      where: {
        profile: { code: profileCode },
        place: { status: PlaceStatus.APPROVED },
      },
      take: 12,
      orderBy: [{ score: "desc" }],
      select: {
        place: {
          select: candidateSelect,
        },
      },
    }),
    prisma.place.findMany({
      where: {
        status: PlaceStatus.APPROVED,
        latitude: { gte: -6.08, lte: -5.94 },
        longitude: { gte: 105.98, lte: 106.12 },
      },
      take: 12,
      // Jangan pakai orderBy name di DB agar PostgreSQL memakai index bbox
      // (hasil akhir sudah diurutkan berdasarkan nama di JS).
      select: candidateSelect,
    }),
    addPlaceId
      ? prisma.place.findFirst({
          where: { id: addPlaceId, status: PlaceStatus.APPROVED },
          select: candidateSelect,
        })
      : Promise.resolve(null),
  ]);

  const seenIds = new Set<string>();
  const mergedDb: typeof cilegonDb = [];
  for (const row of scoredDb) {
    if (!seenIds.has(row.place.id)) {
      seenIds.add(row.place.id);
      mergedDb.push(row.place);
    }
  }
  for (const place of cilegonDb) {
    if (mergedDb.length >= 12) break;
    if (!seenIds.has(place.id)) {
      seenIds.add(place.id);
      mergedDb.push(place);
    }
  }

  const toCandidate = (p: (typeof cilegonDb)[number]): RouteCandidatePlace => {
    const rawScore = p.scores[0]?.score ?? null;
    const score = rawScore === null ? null : roundScore(rawScore);
    return {
      id: p.id,
      name: p.name,
      categoryName: p.category.name,
      lat: p.latitude,
      lng: p.longitude,
      score,
      color: getScoreLabel(score).color,
    };
  };

  const suggestedPlaces = mergedDb
    .map(toCandidate)
    .sort((a, b) => a.name.localeCompare(b.name));
  const initialStops: RouteCandidatePlace[] = initialAddPlace
    ? [toCandidate(initialAddPlace)]
    : [];

  return (
    <RoutePlannerClient
      initialProfile={profile}
      initialStops={initialStops}
      suggestedPlaces={suggestedPlaces}
    />
  );
}
