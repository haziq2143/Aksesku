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

export type PlaceSearchSuggestion = {
  id: string;
  name: string;
  similarity: number;
};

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
  suggestion?: PlaceSearchSuggestion | null;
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

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

export const DID_YOU_MEAN_THRESHOLD = 0.68;

/**
 * Menghitung tingkat kemiripan (0..1) antara kata pencarian (bisa salah ketik
 * atau salah tangkap STT seperti "alum alun") dengan nama fasilitas nyata.
 */
export function computePlaceNameSimilarity(
  rawQuery: string,
  candidateName: string
): number {
  const qTokens = tokenizePlaceSearchQuery(rawQuery).map((t) => t.toLowerCase());
  const cTokens = tokenizePlaceSearchQuery(candidateName).map((t) =>
    t.toLowerCase()
  );
  if (qTokens.length === 0 || cTokens.length === 0) return 0;

  let totalBest = 0;
  for (const qt of qTokens) {
    let bestForToken = 0;
    for (const ct of cTokens) {
      const maxLen = Math.max(qt.length, ct.length);
      if (maxLen === 0) continue;
      const dist = levenshteinDistance(qt, ct);
      const sim = 1 - dist / maxLen;
      if (sim > bestForToken) bestForToken = sim;
    }
    totalBest += bestForToken;
  }

  const avgTokenSim = totalBest / qTokens.length;
  const flatQ = qTokens.join(" ");
  const flatC = cTokens.join(" ");
  const fullSim =
    1 -
    levenshteinDistance(flatQ, flatC) / Math.max(flatQ.length, flatC.length);

  return Math.round(Math.max(avgTokenSim, fullSim) * 1000) / 1000;
}

export function pickBestPlaceSuggestion(
  rawQuery: string,
  candidates: ReadonlyArray<{ id: string; name: string }>
): PlaceSearchSuggestion | null {
  const qTokens = tokenizePlaceSearchQuery(rawQuery);
  if (qTokens.length === 0 || rawQuery.trim().length < 3) return null;

  let best: PlaceSearchSuggestion | null = null;
  for (const candidate of candidates) {
    const similarity = computePlaceNameSimilarity(rawQuery, candidate.name);
    if (
      similarity >= DID_YOU_MEAN_THRESHOLD &&
      (!best || similarity > best.similarity)
    ) {
      best = {
        id: candidate.id,
        name: candidate.name,
        similarity,
      };
    }
  }
  return best;
}

async function findDidYouMeanSuggestion(
  rawQuery: string
): Promise<PlaceSearchSuggestion | null> {
  const tokens = tokenizePlaceSearchQuery(rawQuery);
  if (tokens.length === 0 || rawQuery.trim().length < 3) return null;

  const chunks = new Set<string>();
  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (lower.length >= 3) {
      chunks.add(lower.slice(0, 3));
      chunks.add(lower.slice(-3));
    } else if (lower.length === 2) {
      chunks.add(lower);
    }
  }

  const chunkList = [...chunks].slice(0, 8);
  if (chunkList.length === 0) return null;

  const candidates = await prisma.place.findMany({
    where: {
      status: PlaceStatus.APPROVED,
      OR: chunkList.map((chunk) => ({
        name: {
          contains: chunk,
          mode: "insensitive",
        },
      })),
    },
    select: {
      id: true,
      name: true,
    },
    take: 80,
  });

  return pickBestPlaceSuggestion(rawQuery, candidates);
}

function buildPlaceWhere(
  query: ParsedPlacesQuery,
  options: { applyBbox: boolean; includeAddress?: boolean }
): Prisma.PlaceWhereInput {
  const where: Prisma.PlaceWhereInput = {
    status: PlaceStatus.APPROVED,
  };

  if (query.q) {
    const tokens = tokenizePlaceSearchQuery(query.q);
    if (tokens.length > 0) {
      where.AND = tokens.map((token) =>
        options.includeAddress
          ? {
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
            }
          : {
              name: {
                contains: token,
                mode: "insensitive",
              },
            }
      );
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

const CATEGORY_CACHE_TTL_MS = 5 * 60 * 1000;
const categoryIdCache = new Map<string, { id: string | null; expiresAt: number }>();

async function resolveClusterCategoryId(
  slug: string
): Promise<string | null> {
  const now = Date.now();
  const cached = categoryIdCache.get(slug);
  if (cached && cached.expiresAt > now) {
    return cached.id;
  }

  const category = await prisma.placeCategory.findFirst({
    where: { slug, isActive: true },
    select: { id: true },
  });
  const id = category?.id ?? null;
  categoryIdCache.set(slug, { id, expiresAt: now + CATEGORY_CACHE_TTL_MS });
  return id;
}

async function listClusterMarkers(
  query: ParsedPlacesQuery
): Promise<{ items: MapItem[]; total: number }> {
  if (!query.bbox || query.zoom === undefined) return { items: [], total: 0 };
  const bbox = query.bbox;
  const step = clusterStepForZoom(query.zoom);
  if (!Number.isFinite(step) || step <= 0) return { items: [], total: 0 };

  let categoryId: string | null = null;
  if (query.category) {
    const resolved = await resolveClusterCategoryId(query.category);
    if (resolved === null) return { items: [], total: 0 };
    categoryId = resolved;
  }

  const categoryFilter = categoryId
    ? Prisma.sql`AND "categoryId" = ${categoryId}`
    : Prisma.empty;
  // step dihitung murni dari integer zoom (0..19) via clusterStepForZoom sehingga
  // aman di-inline agar PostgreSQL selalu memakai custom plan tanpa transaksi SET LOCAL.
  const stepSql = Prisma.raw(String(step));

  const rows = await prisma.$queryRaw<
    Array<{
      gx: number;
      gy: number;
      lat: number;
      lng: number;
      count: number;
      sampleId: string;
      totalPlaces: number;
    }>
  >(Prisma.sql`
    SELECT
      FLOOR("longitude" / ${stepSql})::int AS gx,
      FLOOR("latitude" / ${stepSql})::int AS gy,
      AVG("latitude")::float8 AS lat,
      AVG("longitude")::float8 AS lng,
      COUNT(*)::int AS count,
      MIN("id") AS "sampleId",
      SUM(COUNT(*)) OVER ()::int AS "totalPlaces"
    FROM "Place"
    WHERE "status" = 'APPROVED'
      AND "latitude" BETWEEN ${bbox.minLat} AND ${bbox.maxLat}
      AND "longitude" BETWEEN ${bbox.minLng} AND ${bbox.maxLng}
      ${categoryFilter}
    GROUP BY gx, gy
    ORDER BY count DESC, gx ASC, gy ASC
    LIMIT ${query.limit}
  `);

  const total = rows.length > 0 ? Number(rows[0].totalPlaces) : 0;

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
  return { items, total };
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
  // Pencarian awal hanya memindai kolom `name` agar memakai index GIN trigram;
  // fallback ke `name OR address` hanya dijalankan bila hasil nama kosong (0).
  let where = buildPlaceWhere(query, {
    applyBbox,
    includeAddress: false,
  });
  const canCluster =
    !searchMode &&
    query.bbox !== undefined &&
    query.zoom !== undefined &&
    query.zoom <= CLUSTER_MAX_ZOOM &&
    query.minScore === undefined;

  const listSkip = (query.page - 1) * query.pageSize;

  const executeNonClusterQuery = async (
    targetWhere: Prisma.PlaceWhereInput
  ): Promise<{
    total: number;
    listMarkers: PlaceMarker[];
    mapItems: MapItem[];
  }> => {
    if (listSkip === 0 && query.pageSize <= query.limit) {
      // Mode marker/cari halaman 1: ambil sekali sebesar limit lalu potong list,
      // hindari 2x query identik ke tabel Place.
      const [countResult, markerRows] = await Promise.all([
        prisma.place.count({ where: targetWhere }),
        fetchMarkerRows({
          where: targetWhere,
          profileCode: query.profileCode,
          skip: 0,
          take: query.limit,
        }),
      ]);
      const allMarkers = rowsToMarkers(markerRows);
      return {
        total: countResult,
        listMarkers: allMarkers.slice(0, query.pageSize),
        mapItems: allMarkers,
      };
    }

    const [countResult, listRows, markerRows] = await Promise.all([
      prisma.place.count({ where: targetWhere }),
      fetchMarkerRows({
        where: targetWhere,
        profileCode: query.profileCode,
        skip: listSkip,
        take: query.pageSize,
      }),
      fetchMarkerRows({
        where: targetWhere,
        profileCode: query.profileCode,
        skip: 0,
        take: query.limit,
      }),
    ]);
    return {
      total: countResult,
      listMarkers: rowsToMarkers(listRows),
      mapItems: rowsToMarkers(markerRows),
    };
  };

  let total: number;
  let listMarkers: PlaceMarker[];
  let mapResult: { data: MapItem[]; mode: "clusters" | "markers" | "search" };

  if (canCluster) {
    // Mode cluster: totalPlaces dihitung lewat window function di query cluster
    // sehingga tidak perlu menjalankan prisma.place.count() 100k+ baris terpisah.
    const [listRows, clusterResult] = await Promise.all([
      fetchMarkerRows({
        where,
        profileCode: query.profileCode,
        skip: listSkip,
        take: query.pageSize,
      }),
      listClusterMarkers(query),
    ]);
    total = clusterResult.total;
    listMarkers = rowsToMarkers(listRows);
    mapResult = {
      data: clusterResult.items,
      mode: "clusters",
    };
  } else {
    let result = await executeNonClusterQuery(where);
    if (searchMode && result.total === 0) {
      where = buildPlaceWhere(query, { applyBbox, includeAddress: true });
      result = await executeNonClusterQuery(where);
    }
    total = result.total;
    listMarkers = result.listMarkers;
    mapResult = {
      data: result.mapItems,
      mode: searchMode ? "search" : "markers",
    };
  }

  const suggestion =
    total === 0 && query.q ? await findDidYouMeanSuggestion(query.q) : null;

  return {
    data: mapResult.data,
    list: listMarkers,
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
      suggestion,
    },
  };
}
