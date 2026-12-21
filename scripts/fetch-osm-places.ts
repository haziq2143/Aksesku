import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  SEED_CSV_COLUMNS,
  validateSeedCsv,
  type VerifiedSeedRow,
} from "./import-seed-locations";
import { REGION_PRESETS } from "./osm-regions";

export { REGION_PRESETS };

/**
 * Ambil fasilitas publik nyata dari OpenStreetMap lewat Overpass API dan
 * tulis CSV provenance untuk diimpor dengan scripts/import-seed-locations.ts.
 *
 * Batasan yang disengaja:
 * - Hanya sumber OpenStreetMap/Overpass; tidak mengambil data Google Maps.
 * - Tidak menulis database, PlaceScore, atau Submission. Skor tetap kosong
 *   sampai ada checklist kontributor yang disetujui admin.
 * - Satu wilayah diambil per batch dengan batas jumlah baris agar peta ringan.
 * - verified_by berisi atribusi sumber; verified_at memakai tanggal snapshot OSM
 *   (osm3s.timestamp_osm_base), bukan klaim kunjungan lapangan tim.
 */

export type OsmCategorySlug =
  | "rumah-sakit"
  | "stasiun"
  | "kampus"
  | "kantor-layanan"
  | "perpustakaan"
  | "taman"
  | "pusat-belanja"
  | "tempat-ibadah";

export const OSM_CATEGORY_ORDER: readonly OsmCategorySlug[] = [
  "rumah-sakit",
  "stasiun",
  "kampus",
  "kantor-layanan",
  "perpustakaan",
  "taman",
  "pusat-belanja",
  "tempat-ibadah",
];

export type OsmBoundingBox = {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
};

export type OverpassScope =
  | { kind: "area"; areaId: number }
  | { kind: "bbox"; bbox: OsmBoundingBox };

export type OverpassElement = {
  type?: unknown;
  id?: unknown;
  lat?: unknown;
  lon?: unknown;
  center?: { lat?: unknown; lon?: unknown } | null;
  tags?: Record<string, unknown> | null;
};

export type OverpassResponse = {
  elements?: unknown;
  osm3s?: {
    timestamp_osm_base?: unknown;
    timestamp_areas_base?: unknown;
  } | null;
  remark?: unknown;
};

export type RegionPreset = {
  slug: string;
  name: string;
  iso?: string;
  relationId: number | null;
  bbox: OsmBoundingBox;
};

export const VERIFIED_BY_OSM = "OpenStreetMap contributors (Overpass API)";

export const DEFAULT_OVERPASS_ENDPOINTS: readonly string[] = [
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

const USER_AGENT = "AksesKu-OSM-Import/0.1 (local development)";
const MAX_CSV_ADDRESS_LENGTH = 240;
const DEFAULT_MAX_PLACES = 100;
const DEFAULT_TIMEOUT_SEC = 60;
const DEFAULT_RETRIES = 4;
const OVERPASS_AREA_OFFSET = 3_600_000_000;

type OsmCategoryDefinition = {
  slug: OsmCategorySlug;
  filters: readonly string[];
  accept?: (tags: Record<string, unknown>, name: string) => boolean;
  rankBonus: (tags: Record<string, unknown>, normalizedName: string) => number;
};

function tagText(tags: Record<string, unknown>, key: string): string {
  const value = tags[key];
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function isPostOfficeElement(tags: Record<string, unknown>, name: string): boolean {
  if (tagText(tags, "amenity") !== "post_office") {
    return false;
  }
  // Operator pos swasta (JNE/J&T/TIKI) bukan kantor layanan publik.
  return /pos indonesia|kantor pos/i.test(`${name} ${tagText(tags, "operator")}`);
}

export const OSM_CATEGORY_DEFINITIONS: readonly OsmCategoryDefinition[] = [
  {
    slug: "rumah-sakit",
    filters: [
      'nwr["amenity"="hospital"]',
      'nwr["amenity"="clinic"]',
      'nwr["healthcare"="hospital"]',
      'nwr["healthcare"="clinic"]',
      'nwr["healthcare"="centre"]',
    ],
    rankBonus: (tags, normalizedName) => {
      if (tagText(tags, "amenity") === "hospital" || tagText(tags, "healthcare") === "hospital") {
        return 6;
      }
      if (normalizedName.includes("puskesmas")) {
        return 5;
      }
      if (
        tagText(tags, "amenity") === "clinic" ||
        tagText(tags, "healthcare") === "clinic" ||
        tagText(tags, "healthcare") === "centre"
      ) {
        return 2;
      }
      return 1;
    },
  },
  {
    slug: "stasiun",
    filters: [
      'nwr["railway"="station"]',
      'nwr["railway"="halt"]',
      'nwr["amenity"="bus_station"]',
      'nwr["public_transport"="station"]',
      'nwr["highway"="bus_stop"]',
    ],
    rankBonus: (tags) => {
      if (tagText(tags, "railway") === "station") return 6;
      if (tagText(tags, "public_transport") === "station") return 5;
      if (tagText(tags, "amenity") === "bus_station") return 4;
      if (tagText(tags, "railway") === "halt") return 4;
      if (tagText(tags, "highway") === "bus_stop") return 1;
      return 0;
    },
  },
  {
    slug: "kampus",
    filters: [
      'nwr["amenity"="university"]',
      'nwr["amenity"="college"]',
      'nwr["amenity"="school"]',
    ],
    rankBonus: (tags) => {
      const amenity = tagText(tags, "amenity");
      if (amenity === "university") return 6;
      if (amenity === "college") return 4;
      if (amenity === "school") return 2;
      return 0;
    },
  },
  {
    slug: "kantor-layanan",
    filters: [
      'nwr["office"="government"]',
      'nwr["amenity"="townhall"]',
      'nwr["amenity"="post_office"]',
      'nwr["amenity"="police"]',
      'nwr["amenity"="fire_station"]',
    ],
    accept: (tags, name) => {
      if (tagText(tags, "amenity") === "post_office") {
        return isPostOfficeElement(tags, name);
      }
      return true;
    },
    rankBonus: (tags) => {
      const amenity = tagText(tags, "amenity");
      if (amenity === "townhall") return 6;
      if (amenity === "post_office") return 4;
      if (amenity === "police") return 4;
      if (amenity === "fire_station") return 4;
      if (tagText(tags, "office") === "government") return 2;
      return 0;
    },
  },
  {
    slug: "perpustakaan",
    filters: ['nwr["amenity"="library"]'],
    rankBonus: () => 2,
  },
  {
    slug: "taman",
    filters: [
      'nwr["leisure"="park"]',
      'nwr["leisure"="garden"]',
      'nwr["leisure"="playground"]',
    ],
    rankBonus: (tags) => {
      const leisure = tagText(tags, "leisure");
      if (leisure === "park") return 3;
      if (leisure === "garden") return 2;
      if (leisure === "playground") return 1;
      return 0;
    },
  },
  {
    slug: "pusat-belanja",
    filters: [
      'nwr["shop"="mall"]',
      'nwr["shop"="department_store"]',
      'nwr["shop"="supermarket"]',
      'nwr["amenity"="marketplace"]',
    ],
    rankBonus: (tags) => {
      const shop = tagText(tags, "shop");
      if (shop === "mall") return 5;
      if (shop === "department_store") return 4;
      if (tagText(tags, "amenity") === "marketplace") return 4;
      if (shop === "supermarket") return 1;
      return 0;
    },
  },
  {
    slug: "tempat-ibadah",
    filters: ['nwr["amenity"="place_of_worship"]'],
    rankBonus: () => 0,
  },
];

const CATEGORY_BY_SLUG = new Map(
  OSM_CATEGORY_DEFINITIONS.map((definition) => [definition.slug, definition])
);

function formatScopeCoordinate(value: number): string {
  if (!Number.isFinite(value)) {
    throw new Error("Koordinat bbox tidak valid.");
  }
  return String(value);
}

export function buildCategoryQuery(
  categorySlug: OsmCategorySlug,
  scope: OverpassScope,
  timeoutSec: number = DEFAULT_TIMEOUT_SEC
): string {
  const definition = CATEGORY_BY_SLUG.get(categorySlug);
  if (!definition) {
    throw new Error(`Kategori OSM tidak dikenal: ${categorySlug}`);
  }
  if (!Number.isInteger(timeoutSec) || timeoutSec < 1 || timeoutSec > 180) {
    throw new Error("Timeout query harus bilangan bulat 1–180 detik.");
  }

  let scopeSuffix: string;
  const lines: string[] = [`[out:json][timeout:${timeoutSec}];`];

  if (scope.kind === "area") {
    if (!Number.isInteger(scope.areaId) || scope.areaId <= 0) {
      throw new Error("Area ID Overpass tidak valid.");
    }
    lines.push(`area(${scope.areaId})->.a;`);
    scopeSuffix = "(area.a)";
  } else {
    const { minLng, minLat, maxLng, maxLat } = scope.bbox;
    if (
      !Number.isFinite(minLng) ||
      !Number.isFinite(minLat) ||
      !Number.isFinite(maxLng) ||
      !Number.isFinite(maxLat) ||
      minLng < -180 ||
      maxLng > 180 ||
      minLat < -90 ||
      maxLat > 90 ||
      minLng > maxLng ||
      minLat > maxLat
    ) {
      throw new Error("Bbox harus minLng,minLat,maxLng,maxLat dengan rentang valid.");
    }
    // Urutan bbox Overpass: south,west,north,east.
    scopeSuffix = `(${formatScopeCoordinate(minLat)},${formatScopeCoordinate(minLng)},${formatScopeCoordinate(maxLat)},${formatScopeCoordinate(maxLng)})`;
  }

  lines.push("(");
  for (const filter of definition.filters) {
    lines.push(`  ${filter}${scopeSuffix};`);
  }
  lines.push(");");
  lines.push("out tags center;");
  return lines.join("\n");
}

export type FetchOverpassOptions = {
  endpoints?: readonly string[];
  timeoutSec?: number;
  retries?: number;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
};

export type FetchOverpassResult = {
  json: OverpassResponse;
  endpoint: string;
  attempts: number;
};

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "kesalahan tidak diketahui";
}

export async function fetchOverpassJson(
  query: string,
  options: FetchOverpassOptions = {}
): Promise<FetchOverpassResult> {
  const endpoints =
    options.endpoints && options.endpoints.length > 0
      ? options.endpoints
      : DEFAULT_OVERPASS_ENDPOINTS;
  const timeoutSec = options.timeoutSec ?? DEFAULT_TIMEOUT_SEC;
  const retries = options.retries ?? DEFAULT_RETRIES;
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleepImpl = options.sleepImpl ?? defaultSleep;

  if (!Number.isInteger(retries) || retries < 1 || retries > 10) {
    throw new Error("Jumlah percobaan harus bilangan bulat 1–10.");
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= retries; attempt++) {
    const endpoint = endpoints[(attempt - 1) % endpoints.length];
    try {
      const response = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": USER_AGENT,
        },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout((timeoutSec + 15) * 1000),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const text = await response.text();
      let json: OverpassResponse;
      try {
        json = JSON.parse(text) as OverpassResponse;
      } catch {
        throw new Error("respon Overpass bukan JSON");
      }
      if (!json || typeof json !== "object" || !Array.isArray(json.elements)) {
        throw new Error("respon Overpass tidak berisi elements");
      }
      if (typeof json.remark === "string" && json.remark.trim().length > 0) {
        throw new Error(`Overpass remark: ${json.remark.trim()}`);
      }
      return { json, endpoint, attempts: attempt };
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        await sleepImpl(Math.min(15_000, 1500 * 2 ** (attempt - 1)));
      }
    }
  }

  throw new Error(
    `Overpass gagal setelah ${retries} percobaan: ${errorMessage(lastError)}`
  );
}

export function normalizeOsmText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim();
}

export function buildOsmAddress(tags: Record<string, unknown>): string | null {
  const full = tagText(tags, "addr:full");
  if (full) {
    return full.length <= MAX_CSV_ADDRESS_LENGTH ? full : null;
  }

  const street = tagText(tags, "addr:street") || tagText(tags, "addr:place");
  if (!street) return null;

  const number = tagText(tags, "addr:housenumber");
  let line = street;
  if (number) {
    line = /^\d/.test(number) ? `${street} No. ${number}` : `${street} ${number}`;
  }
  return line.length <= MAX_CSV_ADDRESS_LENGTH ? line : null;
}

export function extractOsmCoordinates(element: OverpassElement): {
  latitude: number;
  longitude: number;
} | null {
  const rawLat =
    typeof element.lat === "number" ? element.lat : element.center?.lat;
  const rawLon =
    typeof element.lon === "number" ? element.lon : element.center?.lon;
  if (
    typeof rawLat !== "number" ||
    typeof rawLon !== "number" ||
    !Number.isFinite(rawLat) ||
    !Number.isFinite(rawLon) ||
    rawLat < -90 ||
    rawLat > 90 ||
    rawLon < -180 ||
    rawLon > 180
  ) {
    return null;
  }
  return { latitude: rawLat, longitude: rawLon };
}

export function osmElementKey(element: OverpassElement): string | null {
  if (
    typeof element.type !== "string" ||
    !["node", "way", "relation"].includes(element.type) ||
    typeof element.id !== "number" ||
    !Number.isInteger(element.id) ||
    element.id <= 0
  ) {
    return null;
  }
  return `${element.type}/${element.id}`;
}

export function osmSourceUrl(type: string, id: number): string {
  return `https://www.openstreetmap.org/${type}/${id}`;
}

export function extractSnapshotDate(
  response: OverpassResponse,
  fallbackDate: string
): string {
  const raw = response.osm3s?.timestamp_osm_base;
  if (typeof raw === "string") {
    const match = raw.match(/^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}Z$/);
    if (match) return match[1];
  }
  return fallbackDate;
}

function formatCoordinate(value: number): string {
  return String(Number(value.toFixed(7)));
}

export function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value) || /^\s|\s$/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

type SeedCsvDraft = {
  name: string;
  categorySlug: string;
  address: string | null;
  latitude: number;
  longitude: number;
  source: "osm";
  sourceUrl: string;
  verifiedBy: string;
  verifiedAt: string;
};

function formatSeedDraftRow(draft: SeedCsvDraft): string {
  return [
    draft.name,
    draft.categorySlug,
    draft.address ?? "",
    formatCoordinate(draft.latitude),
    formatCoordinate(draft.longitude),
    draft.source,
    draft.sourceUrl,
    draft.verifiedBy,
    draft.verifiedAt,
  ]
    .map(escapeCsvCell)
    .join(",");
}

export function formatSeedCsv(rows: readonly VerifiedSeedRow[]): string {
  const lines = [SEED_CSV_COLUMNS.join(",")];
  for (const row of rows) {
    lines.push(
      formatSeedDraftRow({
        name: row.name,
        categorySlug: row.categorySlug,
        address: row.address,
        latitude: row.latitude,
        longitude: row.longitude,
        source: "osm",
        sourceUrl: row.sourceUrl,
        verifiedBy: row.verifiedBy,
        verifiedAt: row.verifiedAt,
      })
    );
  }
  return `${lines.join("\n")}\n`;
}

function scoreOsmCandidate(
  definition: OsmCategoryDefinition,
  element: OverpassElement,
  tags: Record<string, unknown>,
  normalizedName: string
): number {
  let score = 0;
  if (tagText(tags, "wikidata") || tagText(tags, "wikipedia")) score += 6;
  if (tagText(tags, "website") || tagText(tags, "contact:website")) score += 3;
  if (tagText(tags, "phone") || tagText(tags, "contact:phone")) score += 2;
  if (tagText(tags, "opening_hours")) score += 1;
  if (
    tagText(tags, "addr:full") ||
    (tagText(tags, "addr:street") && tagText(tags, "addr:housenumber"))
  ) {
    score += 2;
  } else if (tagText(tags, "addr:street")) {
    score += 1;
  }
  if (element.type === "way" || element.type === "relation") score += 1;
  return score + definition.rankBonus(tags, normalizedName);
}

export type CategoryFetchResult = {
  slug: OsmCategorySlug;
  elements: readonly OverpassElement[];
  snapshotBase: string | null;
  endpoint?: string;
};

export type SelectionOptions = {
  maxPlaces?: number;
  maxPerCategory?: number | null;
  /**
   * Tolak nama+kategori duplikat di dalam satu kategori. Default true untuk
   * kompatibilitas pilot; impor nasional memakai false karena banyak fasilitas
   * publik di provinsi berbeda memiliki nama sama (mis. "Masjid Al-Ikhlas").
   * Identitas unik tetap dijamin oleh elemen OSM (source_url).
   */
  dedupeNames?: boolean;
  now?: Date;
};

export type CategorySelectionStats = {
  slug: OsmCategorySlug;
  elementsFetched: number;
  eligibleCandidates: number;
  selectedRows: number;
  skipped: Record<string, number>;
  snapshotBase: string | null;
  verifiedAt: string;
};

export type SelectionResult = {
  rows: VerifiedSeedRow[];
  categories: CategorySelectionStats[];
  skipped: Record<string, number>;
  totalElementsFetched: number;
  totalEligibleCandidates: number;
  maxPlaces: number;
  maxPerCategory: number | null;
  dedupeNames: boolean;
};

type RankedCandidate = {
  elementKey: string;
  elementType: "node" | "way" | "relation";
  elementId: number;
  score: number;
  name: string;
  row: VerifiedSeedRow;
};

function compareCandidate(a: RankedCandidate, b: RankedCandidate): number {
  if (a.score !== b.score) return b.score - a.score;
  const nameA = a.name.toLowerCase();
  const nameB = b.name.toLowerCase();
  if (nameA !== nameB) return nameA < nameB ? -1 : 1;
  const typeOrder = { node: 0, way: 1, relation: 2 } as const;
  if (a.elementType !== b.elementType) {
    return typeOrder[a.elementType] - typeOrder[b.elementType];
  }
  return a.elementId - b.elementId;
}

function incrementSkip(target: Record<string, number>, reason: string): void {
  target[reason] = (target[reason] ?? 0) + 1;
}

function validateDraftRow(
  draft: SeedCsvDraft,
  now: Date
): { row: VerifiedSeedRow | null; error: string | null } {
  const header = SEED_CSV_COLUMNS.join(",");
  const result = validateSeedCsv(
    `${header}\n${formatSeedDraftRow(draft)}\n`,
    now
  );
  if (result.errors.length > 0 || result.rows.length !== 1) {
    return {
      row: null,
      error: result.errors[0] ?? "baris tidak lolos validasi importer",
    };
  }
  return { row: result.rows[0], error: null };
}

export function selectSeedRows(
  categoryResults: readonly CategoryFetchResult[],
  options: SelectionOptions = {}
): SelectionResult {
  const maxPlaces = options.maxPlaces ?? DEFAULT_MAX_PLACES;
  if (!Number.isInteger(maxPlaces) || maxPlaces < 1) {
    throw new Error("maxPlaces harus bilangan bulat positif.");
  }
  const maxPerCategory =
    options.maxPerCategory === undefined ? null : options.maxPerCategory;
  if (
    maxPerCategory !== null &&
    (!Number.isInteger(maxPerCategory) || maxPerCategory < 1)
  ) {
    throw new Error("maxPerCategory harus bilangan bulat positif atau null.");
  }
  const now = options.now ?? new Date();
  const fallbackVerifiedDate = now.toISOString().slice(0, 10);

  const resultsBySlug = new Map<OsmCategorySlug, CategoryFetchResult>();
  for (const result of categoryResults) {
    if (!CATEGORY_BY_SLUG.has(result.slug)) {
      throw new Error(`Kategori OSM tidak dikenal: ${result.slug}`);
    }
    resultsBySlug.set(result.slug, result);
  }

  const seenElementKeys = new Set<string>();
  const categoryStats: CategorySelectionStats[] = [];
  const aggregatedSkipped: Record<string, number> = {};
  const buckets = new Map<OsmCategorySlug, RankedCandidate[]>();

  for (const definition of OSM_CATEGORY_DEFINITIONS) {
    const result = resultsBySlug.get(definition.slug);
    const elements = result?.elements ?? [];
    const skipped: Record<string, number> = {};
    const verifiedAt = result
      ? extractSnapshotDate(
          { osm3s: { timestamp_osm_base: result.snapshotBase } },
          fallbackVerifiedDate
        )
      : fallbackVerifiedDate;

    const validCandidates: RankedCandidate[] = [];

    for (const rawElement of elements) {
      if (!rawElement || typeof rawElement !== "object") {
        incrementSkip(skipped, "invalid_osm_element");
        continue;
      }
      const elementKey = osmElementKey(rawElement);
      if (!elementKey) {
        incrementSkip(skipped, "invalid_osm_element");
        continue;
      }
      if (seenElementKeys.has(elementKey)) {
        incrementSkip(skipped, "duplicate_osm_element");
        continue;
      }

      const elementType = rawElement.type as "node" | "way" | "relation";
      const elementId = rawElement.id as number;
      const tags =
        rawElement.tags && typeof rawElement.tags === "object"
          ? rawElement.tags
          : {};
      const name = normalizeOsmText(tags.name);
      if (!name) {
        incrementSkip(skipped, "missing_name");
        continue;
      }
      if (name.length < 2 || name.length > 120) {
        incrementSkip(skipped, "name_out_of_range");
        continue;
      }
      if (definition.accept && !definition.accept(tags, name)) {
        incrementSkip(skipped, "filtered_non_public_service");
        continue;
      }

      const coordinates = extractOsmCoordinates(rawElement);
      if (!coordinates) {
        incrementSkip(skipped, "missing_coordinates");
        continue;
      }

      const draft: SeedCsvDraft = {
        name,
        categorySlug: definition.slug,
        address: buildOsmAddress(tags),
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        source: "osm",
        sourceUrl: osmSourceUrl(elementType, elementId),
        verifiedBy: VERIFIED_BY_OSM,
        verifiedAt,
      };
      const validation = validateDraftRow(draft, now);
      if (!validation.row) {
        incrementSkip(skipped, "invalid_row");
        continue;
      }

      seenElementKeys.add(elementKey);
      validCandidates.push({
        elementKey,
        elementType,
        elementId,
        name,
        row: validation.row,
        score: scoreOsmCandidate(
          definition,
          rawElement,
          tags,
          name.toLowerCase()
        ),
      });
    }

    validCandidates.sort(compareCandidate);

    const deduped: RankedCandidate[] = [];
    const seenNameKeys = new Set<string>();
    const dedupeNames = options.dedupeNames ?? true;
    for (const candidate of validCandidates) {
      if (dedupeNames) {
        const nameKey = `${candidate.name.toLowerCase()}::${definition.slug}`;
        if (seenNameKeys.has(nameKey)) {
          incrementSkip(skipped, "duplicate_name_category");
          continue;
        }
        seenNameKeys.add(nameKey);
      }
      deduped.push(candidate);
    }

    const eligible = deduped.length;
    const limitedBucket =
      maxPerCategory === null ? deduped : deduped.slice(0, maxPerCategory);
    buckets.set(definition.slug, limitedBucket);

    for (const [reason, count] of Object.entries(skipped)) {
      aggregatedSkipped[reason] = (aggregatedSkipped[reason] ?? 0) + count;
    }

    categoryStats.push({
      slug: definition.slug,
      elementsFetched: elements.length,
      eligibleCandidates: eligible,
      selectedRows: 0,
      skipped,
      snapshotBase: result?.snapshotBase ?? null,
      verifiedAt,
    });
  }

  const selected: RankedCandidate[] = [];
  const pointers = new Map<OsmCategorySlug, number>(
    OSM_CATEGORY_ORDER.map((slug) => [slug, 0])
  );

  let addedInRound = true;
  while (selected.length < maxPlaces && addedInRound) {
    addedInRound = false;
    for (const slug of OSM_CATEGORY_ORDER) {
      if (selected.length >= maxPlaces) break;
      const bucket = buckets.get(slug) ?? [];
      const pointer = pointers.get(slug) ?? 0;
      if (pointer < bucket.length) {
        selected.push(bucket[pointer]);
        pointers.set(slug, pointer + 1);
        addedInRound = true;
      }
    }
  }

  const statsBySlug = new Map(categoryStats.map((stats) => [stats.slug, stats]));
  for (const candidate of selected) {
    const stats = statsBySlug.get(candidate.row.categorySlug as OsmCategorySlug);
    if (stats) stats.selectedRows += 1;
  }

  const sortedRows = selected
    .slice()
    .sort((a, b) => {
      const orderA = OSM_CATEGORY_ORDER.indexOf(
        a.row.categorySlug as OsmCategorySlug
      );
      const orderB = OSM_CATEGORY_ORDER.indexOf(
        b.row.categorySlug as OsmCategorySlug
      );
      if (orderA !== orderB) return orderA - orderB;
      const nameA = a.name.toLowerCase();
      const nameB = b.name.toLowerCase();
      if (nameA !== nameB) return nameA < nameB ? -1 : 1;
      return a.row.sourceUrl < b.row.sourceUrl ? -1 : 1;
    })
    .map((candidate) => candidate.row);

  return {
    rows: sortedRows,
    categories: categoryStats,
    skipped: aggregatedSkipped,
    totalElementsFetched: categoryStats.reduce(
      (sum, stats) => sum + stats.elementsFetched,
      0
    ),
    totalEligibleCandidates: categoryStats.reduce(
      (sum, stats) => sum + stats.eligibleCandidates,
      0
    ),
    maxPlaces,
    maxPerCategory,
    dedupeNames: options.dedupeNames ?? true,
  };
}

function parseBoundingBox(raw: string): OsmBoundingBox {
  const parts = raw.split(",").map((part) => part.trim());
  if (parts.length !== 4 || parts.some((part) => part === "")) {
    throw new Error("Argumen --bbox harus berformat minLng,minLat,maxLng,maxLat.");
  }
  const [minLng, minLat, maxLng, maxLat] = parts.map((part) => Number(part));
  if (
    !Number.isFinite(minLng) ||
    !Number.isFinite(minLat) ||
    !Number.isFinite(maxLng) ||
    !Number.isFinite(maxLat) ||
    minLng < -180 ||
    maxLng > 180 ||
    minLat < -90 ||
    maxLat > 90 ||
    minLng > maxLng ||
    minLat > maxLat
  ) {
    throw new Error("Argumen --bbox memiliki rentang koordinat yang tidak valid.");
  }
  return { minLng, minLat, maxLng, maxLat };
}

function parsePositiveInteger(raw: string, flag: string, max?: number): number {
  const value = Number(raw);
  if (
    !Number.isInteger(value) ||
    value < 1 ||
    (max !== undefined && value > max)
  ) {
    throw new Error(
      `${flag} harus bilangan bulat positif${max ? ` maksimal ${max}` : ""}.`
    );
  }
  return value;
}

export type FetchCliOptions = {
  region: string;
  out: string | null;
  maxPlaces: number;
  maxPerCategory: number | null;
  endpoint: string | null;
  timeoutSec: number;
  retries: number;
  bbox: OsmBoundingBox | null;
  help: boolean;
};

export function parseFetchCliArgs(argv: readonly string[]): FetchCliOptions {
  const options: FetchCliOptions = {
    region: "jakarta-barat",
    out: null,
    maxPlaces: DEFAULT_MAX_PLACES,
    maxPerCategory: null,
    endpoint: null,
    timeoutSec: DEFAULT_TIMEOUT_SEC,
    retries: DEFAULT_RETRIES,
    bbox: null,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    if (arg === "--region" || arg === "--out" || arg === "--endpoint" || arg === "--bbox") {
      const value = argv[i + 1];
      if (!value) throw new Error(`Argumen ${arg} membutuhkan nilai.`);
      i++;
      if (arg === "--region") {
        options.region = value.trim();
        if (!options.region) throw new Error("--region tidak boleh kosong.");
      } else if (arg === "--out") {
        options.out = value;
      } else if (arg === "--endpoint") {
        const url = new URL(value);
        if (url.protocol !== "http:" && url.protocol !== "https:") {
          throw new Error("--endpoint harus URL http atau https.");
        }
        options.endpoint = value;
      } else {
        options.bbox = parseBoundingBox(value);
      }
      continue;
    }
    if (arg === "--max-places" || arg === "--max-per-category" || arg === "--timeout" || arg === "--retries") {
      const value = argv[i + 1];
      if (!value) throw new Error(`Argumen ${arg} membutuhkan nilai.`);
      i++;
      if (arg === "--max-places") {
        options.maxPlaces = parsePositiveInteger(value, arg, 1000);
      } else if (arg === "--max-per-category") {
        options.maxPerCategory = parsePositiveInteger(value, arg, 1000);
      } else if (arg === "--timeout") {
        options.timeoutSec = parsePositiveInteger(value, arg, 180);
        if (options.timeoutSec < 10) {
          throw new Error("--timeout minimal 10 detik.");
        }
      } else {
        options.retries = parsePositiveInteger(value, arg, 10);
      }
      continue;
    }
    throw new Error(`Argumen tidak dikenal: ${arg}`);
  }

  return options;
}

function printHelp(): void {
  console.log(
    [
      "Pemakaian: npm run db:fetch-osm -- [opsi]",
      "",
      "Opsi:",
      "  --region <slug>         Preset wilayah (default: jakarta-barat)",
      "  --bbox <koordinat>      Override bbox: minLng,minLat,maxLng,maxLat",
      "  --out <path>            Path CSV (default: docs/osm/<region>.csv)",
      "  --max-places <n>        Batas total baris batch (default: 100)",
      "  --max-per-category <n>  Batas kandidat per kategori (opsional)",
      "  --endpoint <url>        Pakai satu endpoint Overpass tertentu",
      "  --timeout <detik>       Timeout query Overpass 10–180 (default: 60)",
      "  --retries <n>           Jumlah percobaan 1–10 (default: 4)",
      "  --help                  Tampilkan bantuan ini",
      "",
      "Skrip hanya menulis CSV + manifest di docs/osm/, tidak menulis database.",
      "Langkah berikutnya: dry-run dan --apply dengan npm run db:import-seed.",
    ].join("\n")
  );
}

export function buildManifest(input: {
  region: RegionPreset;
  scope: OverpassScope;
  fetchedAt: string;
  categoryResults: readonly CategoryFetchResult[];
  selection: SelectionResult;
  endpointsUsed: readonly string[];
}): Record<string, unknown> {
  const { region, scope, fetchedAt, categoryResults, selection } = input;
  const snapshotBySlug = new Map(
    categoryResults.map((result) => [result.slug, result])
  );
  const latestSnapshot =
    categoryResults
      .map((result) => result.snapshotBase)
      .filter((value): value is string => typeof value === "string")
      .sort()
      .at(-1) ?? null;

  const skippedReasons: Record<string, string> = {
        missing_name: "Elemen tanpa tag name.",
        name_out_of_range: "Nama di luar 2–120 karakter.",
        missing_coordinates: "Koordinat tidak tersedia/tidak valid.",
        invalid_osm_element: "Tipe/ID elemen OSM tidak valid.",
        filtered_non_public_service:
          "Kantor pos swasta (bukan Pos Indonesia/Kantor Pos) tidak dimasukkan.",
        invalid_row: "Baris tidak lolos validasi importer (mis. placeholder/provenance).",
        duplicate_osm_element: "Elemen OSM sama sudah muncul di kategori lain.",
        duplicate_name_category: "Nama+kategori sama sudah dipakai kandidat lain (importer menolak duplikat).",
      };
      if (!selection.dedupeNames) {
        delete skippedReasons.duplicate_name_category;
      }

  return {
    schemaVersion: 1,
    region: {
      slug: region.slug,
      name: region.name,
      ...(region.iso ? { iso: region.iso } : {}),
      relationId: region.relationId,
      bbox: region.bbox,
    },
    scope,
    generatedAt: fetchedAt,
    source: {
      name: "OpenStreetMap",
      via: "Overpass API",
      license: "ODbL 1.0",
      attribution: "© OpenStreetMap contributors",
      endpointsUsed: input.endpointsUsed,
    },
    snapshot: {
      latestTimestampOsmBase: latestSnapshot,
      verifiedAtMeaning:
        "Tanggal snapshot OSM (osm3s.timestamp_osm_base) per kategori; bukan klaim kunjungan lapangan.",
      verifiedBy: VERIFIED_BY_OSM,
    },
    selection: {
      maxPlaces: selection.maxPlaces,
      maxPerCategory: selection.maxPerCategory,
      dedupeNames: selection.dedupeNames,
      method:
        `Round-robin antar 8 kategori (urutan INITIAL_PLACE_CATEGORIES). Di tiap kategori, kandidat valid diurutkan berdasarkan sinyal kelengkapan OSM (wikidata/wikipedia, website, telepon, jam buka, alamat, geometri) plus prioritas subtype; seri diurutkan nama lalu ID OSM. Duplikat elemen OSM selalu dilewati.${
          selection.dedupeNames
            ? " Duplikat nama+kategori dilewati."
            : " Nama+kategori sama diizinkan (identitas unik per elemen OSM)."
        }`,
      skippedReasons,
    },
    totals: {
      fetchedElements: selection.totalElementsFetched,
      eligibleCandidates: selection.totalEligibleCandidates,
      selectedRows: selection.rows.length,
      skipped: selection.skipped,
    },
    categories: selection.categories.map((stats) => ({
      slug: stats.slug,
      elementsFetched: stats.elementsFetched,
      eligibleCandidates: stats.eligibleCandidates,
      selectedRows: stats.selectedRows,
      remainingEligibleNotSelected:
        stats.eligibleCandidates - stats.selectedRows,
      skipped: stats.skipped,
      snapshotBase:
        snapshotBySlug.get(stats.slug)?.snapshotBase ?? stats.snapshotBase,
      verifiedAt: stats.verifiedAt,
      endpoint: snapshotBySlug.get(stats.slug)?.endpoint ?? null,
    })),
  };
}

async function main(): Promise<void> {
  const options = parseFetchCliArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }

  const preset = REGION_PRESETS[options.region];
  if (!preset) {
    throw new Error(
      `Region preset tidak dikenal: ${options.region}. Tersedia: ${Object.keys(REGION_PRESETS).join(", ")}.`
    );
  }

  const region: RegionPreset = { ...preset, bbox: options.bbox ?? preset.bbox };
  const scope: OverpassScope = options.bbox
    ? { kind: "bbox", bbox: options.bbox }
    : region.relationId
      ? { kind: "area", areaId: OVERPASS_AREA_OFFSET + region.relationId }
      : { kind: "bbox", bbox: region.bbox };

  const outputPath = path.resolve(
    process.cwd(),
    options.out ?? path.join("docs", "osm", `${region.slug}.csv`)
  );
  const metaPath = outputPath.toLowerCase().endsWith(".csv")
    ? `${outputPath.slice(0, -4)}.meta.json`
    : `${outputPath}.meta.json`;

  const now = new Date();
  const fetchedAt = now.toISOString();
  const endpoints = options.endpoint ? [options.endpoint] : DEFAULT_OVERPASS_ENDPOINTS;
  const categoryResults: CategoryFetchResult[] = [];
  const endpointsUsed = new Set<string>();

  console.log(
    `Mengambil OSM via Overpass untuk ${region.name} (${scope.kind === "area" ? `area ${scope.areaId}` : "bbox"}), maksimal ${options.maxPlaces} tempat.`
  );

  for (const definition of OSM_CATEGORY_DEFINITIONS) {
    const query = buildCategoryQuery(definition.slug, scope, options.timeoutSec);
    const response = await fetchOverpassJson(query, {
      endpoints,
      timeoutSec: options.timeoutSec,
      retries: options.retries,
    });
    endpointsUsed.add(response.endpoint);
    const snapshotBase =
      typeof response.json.osm3s?.timestamp_osm_base === "string"
        ? response.json.osm3s.timestamp_osm_base
        : null;
    const elements = response.json.elements as OverpassElement[];
    categoryResults.push({
      slug: definition.slug,
      elements,
      snapshotBase,
      endpoint: response.endpoint,
    });
    console.log(
      `- ${definition.slug}: ${elements.length} elemen (${response.endpoint}, percobaan ${response.attempts}, snapshot ${snapshotBase ?? "tidak tersedia"})`
    );
    await defaultSleep(300);
  }

  const selection = selectSeedRows(categoryResults, {
    maxPlaces: options.maxPlaces,
    maxPerCategory: options.maxPerCategory,
    now,
  });
  if (selection.rows.length === 0) {
    throw new Error("Tidak ada lokasi valid yang dapat ditulis; CSV tidak dibuat.");
  }

  const csv = formatSeedCsv(selection.rows);
  const verified = validateSeedCsv(csv, now);
  if (verified.errors.length > 0) {
    throw new Error(
      `CSV hasil gagal validasi importer: ${verified.errors.slice(0, 3).join(" | ")}`
    );
  }

  const manifest = buildManifest({
    region,
    scope,
    fetchedAt,
    categoryResults,
    selection,
    endpointsUsed: [...endpointsUsed],
  });

  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, csv, "utf8");
  await writeFile(metaPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  console.log(
    `Selesai: ${selection.rows.length} baris dari ${selection.totalEligibleCandidates} kandidat valid (${selection.totalElementsFetched} elemen OSM) ditulis ke ${path.relative(process.cwd(), outputPath)} dan ${path.relative(process.cwd(), metaPath)}.`
  );
  console.log(
    "Langkah berikutnya: dry-run lalu --apply dengan npm run db:import-seed -- --file <csv> [--apply]."
  );
}

const isDirectRun = (() => {
  const entry = process.argv[1];
  if (!entry) return false;
  const current = path.resolve(fileURLToPath(import.meta.url));
  const invoked = path.resolve(entry);
  return process.platform === "win32"
    ? current.toLowerCase() === invoked.toLowerCase()
    : current === invoked;
})();

if (isDirectRun) {
  main().catch((error) => {
    console.error(
      error instanceof Error
        ? error.message
        : "Pengambilan data OSM gagal karena kesalahan tak terduga."
    );
    process.exitCode = 1;
  });
}
