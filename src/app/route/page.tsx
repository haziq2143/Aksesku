import { unstable_cache } from "next/cache";
import { PlaceStatus, type ProfileCode } from "@prisma/client";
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

function buildCandidateSelect(profileCode: ProfileCode) {
  return {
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
}

function mapCandidate(p: {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  category: { name: string };
  scores: Array<{ score: number | null }>;
}): RouteCandidatePlace {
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
}

const getCachedSuggestedPlaces = unstable_cache(
  async (profileCode: ProfileCode): Promise<RouteCandidatePlace[]> => {
    const candidateSelect = buildCandidateSelect(profileCode);
    // Pisahkan query agar PostgreSQL memakai index masing-masing (menghindari OR scan 175k+ baris).
    const [scoredDb, cilegonDb] = await Promise.all([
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
        // Jangan pakai orderBy name di DB agar PostgreSQL memakai index bbox.
        select: candidateSelect,
      }),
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

    return mergedDb
      .map(mapCandidate)
      .sort((a, b) => a.name.localeCompare(b.name));
  },
  ["route-suggested-places"],
  { revalidate: 120 }
);

export default async function RoutePlannerPage({
  searchParams,
}: RoutePageProps) {
  const { profile: rawProfile, add: addPlaceId } = await searchParams;
  const profile = normalizeProfile(rawProfile);
  const profileCode = PROFILE_API_TO_CODE[profile];

  const [suggestedPlaces, initialAddPlace] = await Promise.all([
    getCachedSuggestedPlaces(profileCode),
    addPlaceId
      ? prisma.place.findFirst({
          where: { id: addPlaceId, status: PlaceStatus.APPROVED },
          select: buildCandidateSelect(profileCode),
        })
      : Promise.resolve(null),
  ]);

  const initialStops: RouteCandidatePlace[] = initialAddPlace
    ? [mapCandidate(initialAddPlace)]
    : [];

  return (
    <RoutePlannerClient
      initialProfile={profile}
      initialStops={initialStops}
      suggestedPlaces={suggestedPlaces}
    />
  );
}
