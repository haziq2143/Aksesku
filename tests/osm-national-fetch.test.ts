import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  OSM_CATEGORY_ORDER,
  type CategoryFetchResult,
  type OverpassElement,
} from "../scripts/fetch-osm-places";
import {
  parseNationalFetchArgs,
  processProvince,
  runNationalFetch,
} from "../scripts/fetch-osm-national";
import {
  PROVINCE_PRESETS,
  REGION_PRESETS,
  type ProvincePreset,
} from "../scripts/osm-regions";
import { validateSeedCsv } from "../scripts/import-seed-locations";

const NOW = new Date("2026-12-21T12:00:00.000Z");
const SNAPSHOT = "2026-12-21T08:50:00Z";

describe("preset provinsi OSM", () => {
  it("memuat 38 provinsi unik dengan relation ID dan bbox valid + pilot Jakarta Barat", () => {
    expect(PROVINCE_PRESETS).toHaveLength(38);
    expect(new Set(PROVINCE_PRESETS.map((p) => p.slug)).size).toBe(38);
    expect(new Set(PROVINCE_PRESETS.map((p) => p.relationId)).size).toBe(38);
    for (const province of PROVINCE_PRESETS) {
      expect(province.relationId).toBeGreaterThan(0);
      expect(province.iso).toMatch(/^ID-[A-Z]{2}$/);
      expect(province.bbox.minLng).toBeLessThan(province.bbox.maxLng);
      expect(province.bbox.minLat).toBeLessThan(province.bbox.maxLat);
    }
    expect(REGION_PRESETS["jakarta-barat"]).toMatchObject({
      relationId: 7626001,
    });
    expect(REGION_PRESETS["dki-jakarta"]).toMatchObject({
      slug: "dki-jakarta",
      relationId: 6362934,
    });
  });
});

describe("parseNationalFetchArgs", () => {
  it("mewajibkan --all atau --province dan menolak nilai tidak valid", () => {
    expect(() => parseNationalFetchArgs([])).toThrow(/--province|--all/);
    expect(() =>
      parseNationalFetchArgs(["--province", "tidak-ada"])
    ).toThrow(/tidak dikenal/);
    expect(() =>
      parseNationalFetchArgs(["--all", "--timeout", "999"])
    ).toThrow(/timeout/);
    expect(() =>
      parseNationalFetchArgs(["--all", "--max-places", "0"])
    ).toThrow(/max-places/);
    expect(() =>
      parseNationalFetchArgs(["--all", "--endpoint", "ftp://contoh"])
    ).toThrow(/endpoint/);
    expect(() => parseNationalFetchArgs(["--semua"])).toThrow(/tidak dikenal/);
  });

  it("mengurai daftar provinsi, kategori default, dan opsi cache", () => {
    const options = parseNationalFetchArgs([
      "--province",
      "dki-jakarta, jawa-barat,dki-jakarta",
      "--max-places",
      "500",
      "--max-per-category",
      "100",
      "--out-dir",
      "out",
      "--cache-dir",
      "cache",
      "--timeout",
      "90",
      "--retries",
      "2",
      "--sleep-ms",
      "0",
      "--refresh",
      "--fail-fast",
    ]);
    expect(options).toMatchObject({
      all: false,
      provinces: ["dki-jakarta", "jawa-barat"],
      maxPlaces: 500,
      maxPerCategory: 100,
      outDir: "out",
      cacheDir: "cache",
      timeoutSec: 90,
      retries: 2,
      sleepMs: 0,
      refresh: true,
      failFast: true,
      help: false,
    });

    const all = parseNationalFetchArgs(["--all"]);
    expect(all.provinces).toEqual([]);
    expect(all.maxPlaces).toBe(Number.MAX_SAFE_INTEGER);

    const helped = parseNationalFetchArgs(["--help"]);
    expect(helped.help).toBe(true);
  });
});

function node(
  id: number,
  name: string,
  lat: number,
  lon: number
): OverpassElement {
  return {
    type: "node",
    id,
    lat,
    lon,
    tags: { name, amenity: "park", "addr:full": `Jalan ${name}` },
  };
}

describe("processProvince", () => {
  it("mengambil 8 kategori, menulis CSV + manifest, dan mengizinkan nama sama untuk elemen berbeda", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "aksesku-osm-national-"));
    try {
      const province = REGION_PRESETS["papua"] as ProvincePreset;
      const options = parseNationalFetchArgs([
        "--province",
        "papua",
        "--out-dir",
        dir,
        "--cache-dir",
        path.join(dir, "cache"),
      ]);

      const fetchCategory = vi.fn(
        async ({
          category,
        }: {
          province: ProvincePreset;
          category: string;
          options: unknown;
          endpoints: readonly string[];
          sleep: (ms: number) => Promise<void>;
          log: (message: string) => void;
        }): Promise<CategoryFetchResult> => {
          const elements: OverpassElement[] =
            category === "taman"
              ? [
                  node(101, "Taman Al-Ikhlas", -2.53, 140.71),
                  node(102, "Taman Al-Ikhlas", -2.54, 140.72),
                  {
                    type: "node",
                    id: 103,
                    lat: -2.55,
                    lon: 140.73,
                    tags: { amenity: "park" },
                  },
                ]
              : category === "perpustakaan"
                ? [node(201, "Perpustakaan Daerah Papua", -2.52, 140.7)]
                : [];
          return {
            slug: category as CategoryFetchResult["slug"],
            elements,
            snapshotBase: SNAPSHOT,
            endpoint: "https://overpass.openstreetmap.fr/api/interpreter",
          };
        }
      );

      const result = await processProvince({
        province,
        options,
        fetchCategory,
        log: () => {},
        sleep: async () => {},
        now: NOW,
      });

      expect(result.slug).toBe("papua");
      expect(result.csvRows).toBe(3);
      expect(fetchCategory).toHaveBeenCalledTimes(OSM_CATEGORY_ORDER.length);

      const csv = await readFile(result.csvPath, "utf8");
      const validated = validateSeedCsv(csv, NOW);
      expect(validated.errors).toEqual([]);
      expect(validated.rows).toHaveLength(3);
      expect(
        validated.rows.filter((row) => row.name === "Taman Al-Ikhlas")
      ).toHaveLength(2);
      expect(validated.rows.map((row) => row.osmId).sort()).toEqual([
        "101",
        "102",
        "201",
      ]);
      for (const row of validated.rows) {
        expect(row.source).toBe("OSM");
        expect(row.verifiedAt).toBe("2026-12-21");
        expect(row.verifiedBy).toContain("OpenStreetMap");
      }

      const manifest = JSON.parse(await readFile(result.metaPath, "utf8"));
      expect(manifest.region).toMatchObject({
        slug: "papua",
        name: "Papua",
        iso: "ID-PA",
        relationId: 4521144,
      });
      expect(manifest.totals).toMatchObject({
        fetchedElements: 4,
        eligibleCandidates: 3,
        selectedRows: 3,
      });
      expect(manifest.selection.dedupeNames).toBe(false);
      expect(manifest.selection.method).toContain(
        "Nama+kategori sama diizinkan"
      );
      expect(manifest.selection.skippedReasons.missing_name).toBeDefined();
      expect(manifest.totals.skipped.missing_name).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("runNationalFetch", () => {
  it("melanjutkan provinsi lain saat satu provinsi gagal dan melaporkan kegagalan", async () => {
    const options = parseNationalFetchArgs([
      "--province",
      "bali,aceh",
    ]);
    const processed: string[] = [];
    const result = await runNationalFetch(options, {
      log: () => {},
      errorLog: () => {},
      processProvinceImpl: async ({ province }) => {
        processed.push(province.slug);
        if (province.slug === "bali") {
          throw new Error("Overpass timeout");
        }
        return {
          slug: province.slug,
          csvRows: 1,
          totalElements: 1,
          eligibleCandidates: 1,
          csvPath: `${province.slug}.csv`,
          metaPath: `${province.slug}.meta.json`,
        };
      },
    });

    expect(processed).toEqual(["bali", "aceh"]);
    expect(result.succeeded).toEqual(["aceh"]);
    expect(result.failed).toEqual([
      { slug: "bali", message: "Overpass timeout" },
    ]);
  });
});
