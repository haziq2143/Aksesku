import fs from "node:fs";
import path from "node:path";
import { haversineDistanceMeters } from "../src/server/moderation/geo";
import { validateSeedLocationsCsv } from "./validate-seed-locations";

/**
 * Mengambil daftar fasilitas publik nyata dari OpenStreetMap (Overpass API)
 * untuk ditulis ke docs/seed-locations.csv dengan source=OSM.
 * TIDAK pernah mengarang skor aksesibilitas dari tag OSM.
 *
 * Default area: Kota Cilegon, Banten (-6.0174, 106.0538, radius 6000m).
 *
 * Pemakaian:
 *   npm run data:fetch-osm
 *   npm run data:fetch-osm -- --lat=-6.0174 --lng=106.0538 --radius=6000 --limit=20
 */

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

// Default: Pusat Kota Cilegon, Banten
const DEFAULT_LAT = -6.0174;
const DEFAULT_LNG = 106.0538;
const DEFAULT_RADIUS_M = 6000;
const DEFAULT_LIMIT = 20;

type OverpassElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

type MappedPlace = {
  name: string;
  category: string;
  address: string;
  lat: number;
  lng: number;
  source: "OSM";
  priority: number;
};

function parseNumArg(prefix: string, fallback: number): number {
  const found = process.argv.find((a) => a.startsWith(prefix));
  if (!found) return fallback;
  const parsed = Number(found.slice(prefix.length));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function mapOsmTagsToCategory(
  tags: Record<string, string>
): { category: string; priority: number } | null {
  const amenity = tags.amenity ?? "";
  const railway = tags.railway ?? "";
  const leisure = tags.leisure ?? "";
  const shop = tags.shop ?? "";

  if (amenity === "hospital") return { category: "rumah-sakit", priority: 1 };
  if (amenity === "clinic") return { category: "rumah-sakit", priority: 2 };
  if (railway === "station") return { category: "stasiun", priority: 1 };
  if (amenity === "bus_station" || amenity === "ferry_terminal")
    return { category: "stasiun", priority: 1 };
  if (amenity === "university" || amenity === "college")
    return { category: "kampus", priority: 1 };
  if (amenity === "school") return { category: "kampus", priority: 3 };
  if (
    amenity === "townhall" ||
    amenity === "public_building" ||
    amenity === "post_office" ||
    amenity === "police" ||
    amenity === "courthouse"
  ) {
    return { category: "kantor-layanan", priority: 1 };
  }
  if (amenity === "library") return { category: "perpustakaan", priority: 1 };
  if (leisure === "park") return { category: "taman", priority: 2 };
  if (shop === "mall" || amenity === "marketplace")
    return { category: "pusat-belanja", priority: 1 };
  if (amenity === "place_of_worship")
    return { category: "tempat-ibadah", priority: 3 };

  return null;
}

function buildAddress(tags: Record<string, string>): string {
  const parts = [
    tags["addr:full"],
    tags["addr:street"]
      ? `${tags["addr:street"]}${tags["addr:housenumber"] ? ` No. ${tags["addr:housenumber"]}` : ""}`
      : undefined,
    tags["addr:suburb"] || tags["addr:village"],
    tags["addr:city"] || "Cilegon, Banten",
  ].filter((p): p is string => Boolean(p && p.trim().length > 0));

  const unique = Array.from(new Set(parts));
  return unique.join(", ").slice(0, 250);
}

function escapeCsvCell(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function buildOverpassQuery(lat: number, lng: number, radius: number): string {
  // Konversi radius meter ke bounding box (jauh lebih cepat daripada operator `around:` di Overpass)
  const dLat = radius / 111_000;
  const dLng = radius / (111_000 * Math.cos((lat * Math.PI) / 180));
  const south = (lat - dLat).toFixed(5);
  const west = (lng - dLng).toFixed(5);
  const north = (lat + dLat).toFixed(5);
  const east = (lng + dLng).toFixed(5);
  const bbox = `${south},${west},${north},${east}`;

  return `
[out:json][timeout:25];
(
  node["amenity"~"hospital|clinic|bus_station|ferry_terminal|university|college|townhall|post_office|police|library|marketplace|place_of_worship"]["name"](${bbox});
  way["amenity"~"hospital|clinic|bus_station|ferry_terminal|university|college|townhall|post_office|police|library|marketplace|place_of_worship"]["name"](${bbox});
  node["railway"="station"]["name"](${bbox});
  way["railway"="station"]["name"](${bbox});
  way["leisure"="park"]["name"](${bbox});
  node["shop"="mall"]["name"](${bbox});
  way["shop"="mall"]["name"](${bbox});
);
out center tags;
`.trim();
}

async function queryOverpass(query: string): Promise<OverpassElement[]> {
  let lastError: unknown = null;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          Accept: "application/json",
          "User-Agent": "AksesKu-Competition-SeedFetcher/1.0",
        },
        body: `data=${encodeURIComponent(query)}`,
      });

      const bodyText = await response.text();
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} dari ${endpoint}`);
      }
      if (!bodyText.trim().startsWith("{")) {
        throw new Error(
          `Respons non-JSON dari ${endpoint}: ${bodyText.slice(0, 120)}`
        );
      }

      const json = JSON.parse(bodyText) as { elements?: OverpassElement[] };
      return json.elements ?? [];
    } catch (error) {
      lastError = error;
      console.warn(
        `⚠ Gagal dari ${endpoint} (${error instanceof Error ? error.message : String(error)}), mencoba mirror lain...`
      );
    }
  }

  throw lastError ?? new Error("Semua endpoint Overpass API gagal diakses.");
}

async function main() {
  const lat = parseNumArg("--lat=", DEFAULT_LAT);
  const lng = parseNumArg("--lng=", DEFAULT_LNG);
  const radius = parseNumArg("--radius=", DEFAULT_RADIUS_M);
  const limit = parseNumArg("--limit=", DEFAULT_LIMIT);

  console.log(
    `Mengambil fasilitas publik nyata dari OpenStreetMap (pusat ${lat}, ${lng}, radius ${radius} m)...`
  );

  const query = buildOverpassQuery(lat, lng, radius);
  const elements = await queryOverpass(query);
  console.log(`Ditemukan ${elements.length} entitas mentah dari Overpass.`);

  const candidates: MappedPlace[] = [];
  for (const el of elements) {
    const tags = el.tags;
    if (!tags?.name) continue;

    const name = tags.name.replace(/\s+/g, " ").trim();
    if (name.length < 3 || name.length > 150) continue;

    const mapped = mapOsmTagsToCategory(tags);
    if (!mapped) continue;

    const coordLat = el.lat ?? el.center?.lat;
    const coordLng = el.lon ?? el.center?.lon;
    if (coordLat === undefined || coordLng === undefined) continue;

    candidates.push({
      name,
      category: mapped.category,
      address: buildAddress(tags),
      lat: Number(coordLat.toFixed(6)),
      lng: Number(coordLng.toFixed(6)),
      source: "OSM",
      priority: mapped.priority,
    });
  }

  // Urutkan prioritas tertinggi + terdekat dari pusat kota
  candidates.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    const distA = haversineDistanceMeters(lat, lng, a.lat, a.lng);
    const distB = haversineDistanceMeters(lat, lng, b.lat, b.lng);
    return distA - distB;
  });

  // Pilih secara seimbang lintas kategori (maks 3 per kategori dulu, lalu isi sisa sampai limit)
  const selected: MappedPlace[] = [];
  const countByCategory = new Map<string, number>();

  function canAdd(candidate: MappedPlace, maxPerCategory: number): boolean {
    const currentCatCount = countByCategory.get(candidate.category) ?? 0;
    if (currentCatCount >= maxPerCategory) return false;

    for (const existing of selected) {
      if (existing.name.toLowerCase() === candidate.name.toLowerCase()) {
        return false;
      }
      if (
        haversineDistanceMeters(
          existing.lat,
          existing.lng,
          candidate.lat,
          candidate.lng
        ) < 60
      ) {
        return false;
      }
    }
    return true;
  }

  // Pass 1: maksimal 3 per kategori agar beragam
  for (const candidate of candidates) {
    if (selected.length >= limit) break;
    if (canAdd(candidate, 3)) {
      selected.push(candidate);
      countByCategory.set(
        candidate.category,
        (countByCategory.get(candidate.category) ?? 0) + 1
      );
    }
  }

  // Pass 2: jika masih di bawah target limit, izinkan sampai 5 per kategori
  for (const candidate of candidates) {
    if (selected.length >= limit) break;
    if (canAdd(candidate, 5)) {
      selected.push(candidate);
      countByCategory.set(
        candidate.category,
        (countByCategory.get(candidate.category) ?? 0) + 1
      );
    }
  }

  if (selected.length === 0) {
    throw new Error("Tidak ada fasilitas publik yang cocok ditemukan.");
  }

  const csvPath = path.resolve(process.cwd(), "docs/seed-locations.csv");
  const lines = [
    "name,category,address,lat,lng,source",
    ...selected.map((row) =>
      [
        escapeCsvCell(row.name),
        escapeCsvCell(row.category),
        escapeCsvCell(row.address),
        row.lat.toFixed(6),
        row.lng.toFixed(6),
        row.source,
      ].join(",")
    ),
  ];

  fs.writeFileSync(csvPath, `${lines.join("\n")}\n`, "utf-8");

  console.log(`✔ Berhasil menulis ${selected.length} lokasi nyata Cilegon ke docs/seed-locations.csv:`);
  for (const item of selected) {
    console.log(`  - [${item.category}] ${item.name} (${item.lat}, ${item.lng})`);
  }

  const report = validateSeedLocationsCsv(csvPath);
  if (!report.ok) {
    for (const e of report.errors) console.error(`✖ ${e}`);
    process.exit(1);
  }
  console.log("✔ Validasi CSV lulus 100%!");
}

main().catch((error) => {
  console.error("Gagal mengambil data OSM:", error);
  process.exit(1);
});
