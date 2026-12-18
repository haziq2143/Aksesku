import { PlaceStatus, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  toPlaceMarker,
  type ParsedPlacesQuery,
  type PlaceMarker,
} from "./places-query-schema";

export async function listPlaceMarkers(
  query: ParsedPlacesQuery
): Promise<PlaceMarker[]> {
  const where: Prisma.PlaceWhereInput = {
    status: PlaceStatus.APPROVED,
  };

  if (query.q) {
    where.name = {
      contains: query.q,
      mode: "insensitive",
    };
  }

  if (query.category) {
    where.category = {
      slug: query.category,
      isActive: true,
    };
  }

  if (query.bbox) {
    where.latitude = {
      gte: query.bbox.minLat,
      lte: query.bbox.maxLat,
    };
    where.longitude = {
      gte: query.bbox.minLng,
      lte: query.bbox.maxLng,
    };
  }

  if (query.minScore !== undefined) {
    where.scores = {
      some: {
        profile: { code: query.profileCode },
        score: { gte: query.minScore },
      },
    };
  }

  const places = await prisma.place.findMany({
    where,
    take: query.limit,
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      latitude: true,
      longitude: true,
      category: {
        select: {
          slug: true,
          name: true,
        },
      },
      scores: {
        where: {
          profile: {
            code: query.profileCode,
          },
        },
        take: 1,
        select: {
          score: true,
          completeness: true,
          contributorCount: true,
        },
      },
    },
  });

  return places.map((place) =>
    toPlaceMarker({
      id: place.id,
      name: place.name,
      latitude: place.latitude,
      longitude: place.longitude,
      category: place.category,
      scoreRecord: place.scores[0] ?? null,
    })
  );
}
