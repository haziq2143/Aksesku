import { IssueStatus, PlaceStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  CLUSTER_MAX_ZOOM,
  clusterStepForZoom,
  toPlaceMarker,
  type MapItem,
  type ParsedPlacesQuery,
  type PlaceMarker,
} from "./places-query-schema";

export { CLUSTER_MAX_ZOOM, clusterStepForZoom } from "./places-query-schema";

export type PlacesResponseMeta = {
  profile: string;
  count: number;
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  mode: "clusters" | "markers" | "search";
  truncated: boolean;
  clusterMaxZoom: number;
};

export type PlacesResponse = {
  data: MapItem[];
  list: PlaceMarker[];
  meta: PlacesResponseMeta;
};

export function tokenizePlaceSearchQuery(rawQuery: string): string[] {
  const cleaned = rawQuery
    .trim()
    .replace(/[-_/.,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return [];

  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of cleaned.split(" ")) {
    const token = part.trim();
    const lower = token.toLowerCase();
    if (!token || seen.has(lower)) continue;
    seen.add(lower);
    tokens.push(token);
    if (tokens.length >= 6) break;
  }
  return tokens;
}

function buildPlaceWhere(
  query: ParsedPlacesQuery,
  options: { applyBbox: boolean }
): Prisma.PlaceWhereInput {
  const where: Prisma.PlaceWhereInput = {
    status: PlaceStatus.APPROVED,
  };

  if (query.q) {
    const tokens = tokenizePlaceSearchQuery(query.q);
    if (tokens.length > 0) {
      where.AND = tokens.map((token) => ({
        OR: [
          {
            name: {
              contains: token,
              mode: "insensitive",
            },
          },
          {
            address: {
              contains: token,
              mode: "insensitive",
            },
          },
        ],
      }));
    }
  }

  if (query.category) {
    where.category = {
      slug: query.category,
      isActive: true,
    };
  }

  if (options.applyBbox && query.bbox) {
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

  return where;
}

function markerSelect(
  profileCode: ParsedPlacesQuery["profileCode"],
  now: Date
) {
  return {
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
          code: profileCode,
        },
      },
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
        severity: true,
      },
    },
  } satisfies Prisma.PlaceSelect;
}

type MarkerRow = Prisma.PlaceGetPayload<{
  select: ReturnType<typeof markerSelect>;
}>;

async function fetchMarkerRows(input: {
  where: Prisma.PlaceWhereInput;
  profileCode: ParsedPlacesQuery["profileCode"];
  skip: number;
  take: number;
}): Promise<MarkerRow[]> {
  if (input.take <= 0) return [];
  const now = new Date();
  return prisma.place.findMany({
    where: input.where,
    skip: input.skip,
    take: input.take,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: markerSelect(input.profileCode, now),
  });
}

function rowsToMarkers(rows: readonly MarkerRow[]): PlaceMarker[] {
  return rows.map((place) =>
    toPlaceMarker({
      id: place.id,
      name: place.name,
      latitude: place.latitude,
      longitude: place.longitude,
      category: place.category,
      scoreRecord: place.scores[0] ?? null,
      activeIssues: place.issueReports,
    })
  );
}

/**
 * Daftar marker individual (kompatibilitas API lama). Query nasional memakai
 * getPlacesResponse agar sekaligus mengembalikan cluster + halaman daftar.
 */
export async function listPlaceMarkers(
  query: ParsedPlacesQuery
): Promise<PlaceMarker[]> {
  const where = buildPlaceWhere(query, { applyBbox: true });
  const rows = await fetchMarkerRows({
    where,
    profileCode: query.profileCode,
    skip: 0,
    take: query.limit,
  });
  return rowsToMarkers(rows);
}

async function resolveClusterCategoryId(
  slug: string
): Promise<string | null> {
  const category = await prisma.placeCategory.findFirst({
    where: { slug, isActive: true },
    select: { id: true },
  });
  return category?.id ?? null;
}

async function listClusterMarkers(
  query: ParsedPlacesQuery
): Promise<MapItem[]> {
  if (!query.bbox || query.zoom === undefined) return [];
  const bbox = query.bbox;
  const step = clusterStepForZoom(query.zoom);
  let categoryId: string | null = null;
  if (query.category) {
    const resolved = await resolveClusterCategoryId(query.category);
    if (resolved === null) return [];
    categoryId = resolved;
  }

  const categoryFilter = categoryId
    ? Prisma.sql`AND "categoryId" = ${categoryId}`
    : Prisma.empty;

  // Paksa custom plan: generic plan PostgreSQL untuk grid dinamis memilih
  // index scan + external sort (~260ms) alih-alih seq scan + hash aggregate (~100ms).
  const rows = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET LOCAL plan_cache_mode = force_custom_plan");
    return tx.$queryRaw<
      Array<{
        gx: number;
        gy: number;
        lat: number;
        lng: number;
        count: number;
        sampleId: string;
      }>
    >(Prisma.sql`
      SELECT
        FLOOR("longitude" / ${step})::int AS gx,
        FLOOR("latitude" / ${step})::int AS gy,
        AVG("latitude")::float8 AS lat,
        AVG("longitude")::float8 AS lng,
        COUNT(*)::int AS count,
        MIN("id") AS "sampleId"
      FROM "Place"
      WHERE "status" = 'APPROVED'
        AND "latitude" BETWEEN ${bbox.minLat} AND ${bbox.maxLat}
        AND "longitude" BETWEEN ${bbox.minLng} AND ${bbox.maxLng}
        ${categoryFilter}
      GROUP BY gx, gy
      ORDER BY count DESC, gx ASC, gy ASC
      LIMIT ${query.limit}
    `);
  });

  // Sel berisi satu tempat dikirim sebagai marker individual (bukan cluster "1"),
  // supaya area jarang tetap menampilkan pin tempat yang bisa diklik langsung.
  const singleIds = rows
    .filter((row) => Number(row.count) === 1)
    .map((row) => row.sampleId);
  const markerById = new Map<string, PlaceMarker>();
  if (singleIds.length > 0) {
    const singleRows = await fetchMarkerRows({
      where: { id: { in: singleIds } },
      profileCode: query.profileCode,
      skip: 0,
      take: singleIds.length,
    });
    for (const marker of rowsToMarkers(singleRows)) {
      markerById.set(marker.id, marker);
    }
  }

  const items: MapItem[] = [];
  for (const row of rows) {
    if (Number(row.count) === 1) {
      const marker = markerById.get(row.sampleId);
      if (marker) items.push(marker);
      continue;
    }
    items.push({
      kind: "cluster",
      id: `cluster:${row.gx}:${row.gy}`,
      lat: Number(row.lat),
      lng: Number(row.lng),
      count: Number(row.count),
    });
  }
  return items;
}

/**
 * Respons utama GET /api/places:
 * - `data`: item peta (cluster di zoom rendah, marker individual di zoom tinggi).
 * - `list`: halaman daftar tempat individual (untuk feed desktop/mobile).
 * - `meta.total`: jumlah total sesuai filter (di dalam bbox kecuali mode cari).
 * - Pencarian `q` bersifat nasional: bbox viewport diabaikan.
 */
export async function getPlacesResponse(
  query: ParsedPlacesQuery
): Promise<PlacesResponse> {
  const searchMode = Boolean(query.q);
  const applyBbox = !searchMode && query.bbox !== undefined;
  const where = buildPlaceWhere(query, { applyBbox });
  const canCluster =
    !searchMode &&
    query.bbox !== undefined &&
    query.zoom !== undefined &&
    query.zoom <= CLUSTER_MAX_ZOOM &&
    query.minScore === undefined;

  const total = await prisma.place.count({ where });
  const listSkip = (query.page - 1) * query.pageSize;
  const [listRows, mapResult] = await Promise.all([
    total > listSkip
      ? fetchMarkerRows({
          where,
          profileCode: query.profileCode,
          skip: listSkip,
          take: query.pageSize,
        })
      : Promise.resolve([] as MarkerRow[]),
    canCluster
      ? listClusterMarkers(query).then((items) => ({
          data: items,
          mode: "clusters" as const,
        }))
      : fetchMarkerRows({
          where,
          profileCode: query.profileCode,
          skip: 0,
          take: query.limit,
        }).then((rows) => ({
          data: rowsToMarkers(rows) as MapItem[],
          mode: searchMode ? ("search" as const) : ("markers" as const),
        })),
  ]);

  return {
    data: mapResult.data,
    list: rowsToMarkers(listRows),
    meta: {
      profile: query.profile,
      count: mapResult.data.length,
      total,
      page: query.page,
      pageSize: query.pageSize,
      hasMore: query.page * query.pageSize < total,
      mode: mapResult.mode,
      truncated:
        mapResult.mode !== "clusters" && total > mapResult.data.length,
      clusterMaxZoom: CLUSTER_MAX_ZOOM,
    },
  };
}
