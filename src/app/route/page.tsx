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

  // Ambil 10 fasilitas publik terbaik/terdekat (utamakan area Cilegon / yang sudah dinilai)
  const [suggestedDb, initialAddPlace] = await Promise.all([
    prisma.place.findMany({
      where: {
        status: PlaceStatus.APPROVED,
        OR: [
          {
            latitude: { gte: -6.08, lte: -5.94 },
            longitude: { gte: 105.98, lte: 106.12 },
          },
          { scores: { some: {} } },
        ],
      },
      take: 12,
      orderBy: [{ name: "asc" }],
      select: {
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
      },
    }),
    addPlaceId
      ? prisma.place.findFirst({
          where: { id: addPlaceId, status: PlaceStatus.APPROVED },
          select: {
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
          },
        })
      : Promise.resolve(null),
  ]);

  const toCandidate = (p: (typeof suggestedDb)[number]): RouteCandidatePlace => {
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

  const suggestedPlaces = suggestedDb.map(toCandidate);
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
