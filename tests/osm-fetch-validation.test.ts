import { describe, expect, it, vi } from "vitest";
import { INITIAL_PLACE_CATEGORIES } from "../src/config/scoring";
import {
  DEFAULT_OVERPASS_ENDPOINTS,
  OSM_CATEGORY_ORDER,
  REGION_PRESETS,
  VERIFIED_BY_OSM,
  buildCategoryQuery,
  buildOsmAddress,
  extractOsmCoordinates,
  extractSnapshotDate,
  fetchOverpassJson,
  formatSeedCsv,
  parseFetchCliArgs,
  selectSeedRows,
  type CategoryFetchResult,
  type OverpassElement,
} from "../scripts/fetch-osm-places";
import { validateSeedCsv } from "../scripts/import-seed-locations";

const NOW = new Date("2026-12-21T12:00:00.000Z");
const SNAPSHOT = "2026-12-21T07:33:55Z";

function node(
  id: number,
  tags: Record<string, string>,
  lat = -6.16,
  lon = 106.77
): OverpassElement {
  return { type: "node", id, lat, lon, tags };
}

function way(
  id: number,
  tags: Record<string, string>,
  lat = -6.17,
  lon = 106.78
): OverpassElement {
  return { type: "way", id, center: { lat, lon }, tags };
}

function categoryResult(
  slug: CategoryFetchResult["slug"],
  elements: OverpassElement[],
  snapshotBase: string | null = SNAPSHOT
): CategoryFetchResult {
  return { slug, elements, snapshotBase, endpoint: "https://example.test/overpass" };
}

describe("OSM fetch script config", () => {
  it("selaras dengan urutan kategori seed aktif", () => {
    expect([...OSM_CATEGORY_ORDER]).toEqual(
      INITIAL_PLACE_CATEGORIES.map((category) => category.slug)
    );
  });

  it("menyimpan preset Jakarta Barat dengan relation ID OSM dan bbox valid", () => {
    const preset = REGION_PRESETS["jakarta-barat"];
    expect(preset.relationId).toBe(7626001);
    expect(preset.bbox.minLng).toBeLessThan(preset.bbox.maxLng);
    expect(preset.bbox.minLat).toBeLessThan(preset.bbox.maxLat);
    expect(VERIFIED_BY_OSM).toMatch(/OpenStreetMap/);
  });
});

describe("buildCategoryQuery", () => {
  it("membuat query area dengan filter kategori dan output tags+center", () => {
    const query = buildCategoryQuery(
      "rumah-sakit",
      { kind: "area", areaId: 3607626001 },
      45
    );

    expect(query).toContain("[out:json][timeout:45];");
    expect(query).toContain("area(3607626001)->.a;");
    expect(query).toContain('nwr["amenity"="hospital"](area.a);');
    expect(query).toContain('nwr["healthcare"="clinic"](area.a);');
    expect(query.endsWith("out tags center;")).toBe(true);
  });

  it("memakai urutan bbox Overpass south,west,north,east", () => {
    const query = buildCategoryQuery("perpustakaan", {
      kind: "bbox",
      bbox: { minLng: 106.7, minLat: -6.3, maxLng: 106.9, maxLat: -6.1 },
    });

    expect(query).toContain('nwr["amenity"="library"](-6.3,106.7,-6.1,106.9);');
    expect(query).not.toContain("area(");
  });

  it("menolak kategori, timeout, dan bbox yang tidak valid", () => {
    expect(() =>
      buildCategoryQuery("toko-kecil" as never, { kind: "area", areaId: 1 })
    ).toThrow(/tidak dikenal/);
    expect(() =>
      buildCategoryQuery(
        "taman",
        { kind: "area", areaId: 1 },
        0
      )
    ).toThrow(/Timeout/);
    expect(() =>
      buildCategoryQuery("taman", {
        kind: "bbox",
        bbox: { minLng: 110, minLat: -6, maxLng: 100, maxLat: -7 },
      })
    ).toThrow(/Bbox/);
  });
});

describe("normalisasi elemen OSM", () => {
  it("menyusun alamat dari addr:full atau street+housenumber", () => {
    expect(
      buildOsmAddress({ "addr:full": "Jl. Contoh No. 1, Jakarta" })
    ).toBe("Jl. Contoh No. 1, Jakarta");
    expect(
      buildOsmAddress({
        "addr:street": "Jalan Peta Selatan Raya",
        "addr:housenumber": "12",
      })
    ).toBe("Jalan Peta Selatan Raya No. 12");
    expect(
      buildOsmAddress({
        "addr:street": "Jalan Peta Selatan Raya",
        "addr:housenumber": "Blok AI No. 12",
      })
    ).toBe("Jalan Peta Selatan Raya Blok AI No. 12");
    expect(
      buildOsmAddress({ "addr:street": "x".repeat(241) })
    ).toBeNull();
    expect(buildOsmAddress({})).toBeNull();
  });

  it("mengambil koordinat node dan center way/relation", () => {
    expect(extractOsmCoordinates(node(1, { name: "A" }, -6.1, 106.7))).toEqual({
      latitude: -6.1,
      longitude: 106.7,
    });
    expect(extractOsmCoordinates(way(2, { name: "B" }, -6.2, 106.8))).toEqual({
      latitude: -6.2,
      longitude: 106.8,
    });
    expect(extractOsmCoordinates({ type: "way", id: 3, tags: {} })).toBeNull();
    expect(extractOsmCoordinates(node(4, {}, 91, 106))).toBeNull();
  });

  it("mengubah timestamp snapshot Overpass menjadi tanggal YYYY-MM-DD", () => {
    expect(
      extractSnapshotDate(
        { osm3s: { timestamp_osm_base: "2026-12-21T07:33:55Z" } },
        "2026-12-20"
      )
    ).toBe("2026-12-21");
    expect(extractSnapshotDate({}, "2026-12-20")).toBe("2026-12-20");
    expect(
      extractSnapshotDate(
        { osm3s: { timestamp_osm_base: "bukan-tanggal" } },
        "2026-12-20"
      )
    ).toBe("2026-12-20");
  });
});

describe("selectSeedRows", () => {
  it("memilih seimbang antar kategori dengan provenance OSM lengkap", () => {
    const results: CategoryFetchResult[] = OSM_CATEGORY_ORDER.map((slug, idx) =>
      categoryResult(slug, [
        node(1000 + idx, {
          name: `Fasilitas ${slug}`,
          ...(slug === "rumah-sakit"
            ? { amenity: "clinic" }
            : slug === "stasiun"
              ? { railway: "station" }
              : slug === "kampus"
                ? { amenity: "university" }
                : slug === "kantor-layanan"
                  ? { amenity: "post_office", operator: "Pos Indonesia" }
                  : slug === "perpustakaan"
                    ? { amenity: "library" }
                    : slug === "taman"
                      ? { leisure: "park" }
                      : slug === "pusat-belanja"
                        ? { shop: "mall" }
                        : { amenity: "place_of_worship" }),
          "addr:street": "Jalan Melati",
          "addr:housenumber": "7",
        }),
      ])
    );

    const result = selectSeedRows(results, { maxPlaces: 8, now: NOW });

    expect(result.rows).toHaveLength(8);
    expect(new Set(result.rows.map((row) => row.categorySlug))).toEqual(
      new Set(OSM_CATEGORY_ORDER)
    );
    const first = result.rows[0];
    expect(first.source).toBe("OSM");
    expect(first.address).toBe("Jalan Melati No. 7");
    expect(first.sourceUrl).toBe("https://www.openstreetmap.org/node/1000");
    expect(first.verifiedBy).toBe(VERIFIED_BY_OSM);
    expect(first.verifiedAt).toBe("2026-12-21");
    expect(result.totalElementsFetched).toBe(8);
    expect(result.totalEligibleCandidates).toBe(8);
  });

  it("mengutamakan rumah sakit dan membuang duplikat nama+kategori", () => {
    const result = selectSeedRows(
      [
        categoryResult("rumah-sakit", [
          node(1, {
            name: "Klinik Sama",
            amenity: "clinic",
            website: "https://klinik.example.id",
          }),
          way(2, {
            name: "Klinik Sama",
            amenity: "clinic",
            "addr:street": "Jalan Dua",
          }),
          way(3, {
            name: "Rumah Sakit Utama",
            amenity: "hospital",
            "addr:street": "Jalan Utama",
            "addr:housenumber": "1",
          }),
        ]),
      ],
      { maxPlaces: 10, now: NOW }
    );

    expect(result.rows.map((row) => row.name)).toEqual([
      "Klinik Sama",
      "Rumah Sakit Utama",
    ]);
    expect(result.rows[0].sourceUrl).toBe(
      "https://www.openstreetmap.org/node/1"
    );
    expect(
      result.categories.find((category) => category.slug === "rumah-sakit")
        ?.skipped
    ).toMatchObject({
      duplicate_name_category: 1,
    });
  });

  it("menyaring elemen tanpa nama/koordinat, baris invalid, dan kurir swasta", () => {
    const result = selectSeedRows(
      [
        categoryResult("kantor-layanan", [
          node(10, { amenity: "post_office", name: "JNE" }),
          node(11, { amenity: "post_office", name: "Kantor Pos" }),
          node(12, { amenity: "post_office", name: "Pos Indonesia" }),
          node(13, { amenity: "police", name: "Test Place" }),
          node(14, { amenity: "post_office" }),
          { type: "node", id: 15, tags: { name: "Tanpa Koordinat", amenity: "police" } },
        ]),
      ],
      { maxPlaces: 10, now: NOW }
    );

    expect(result.rows.map((row) => row.name)).toEqual([
      "Kantor Pos",
      "Pos Indonesia",
    ]);
    expect(
      result.categories.find((category) => category.slug === "kantor-layanan")
        ?.skipped
    ).toMatchObject({
      filtered_non_public_service: 1,
      invalid_row: 1,
      missing_name: 1,
      missing_coordinates: 1,
    });
  });

  it("membatasi total batch dan kandidat per kategori", () => {
    const houses = Array.from({ length: 5 }, (_, i) =>
      way(100 + i, {
        name: `Rumah Sakit ${String.fromCharCode(65 + i)}`,
        amenity: "hospital",
        "addr:street": "Jalan Sehat",
        "addr:housenumber": String(i + 1),
      })
    );
    const parks = Array.from({ length: 5 }, (_, i) =>
      way(200 + i, {
        name: `Taman ${String.fromCharCode(65 + i)}`,
        leisure: "park",
        "addr:street": "Jalan Hijau",
        "addr:housenumber": String(i + 1),
      })
    );

    const result = selectSeedRows(
      [categoryResult("rumah-sakit", houses), categoryResult("taman", parks)],
      { maxPlaces: 4, maxPerCategory: 2, now: NOW }
    );

    expect(result.rows).toHaveLength(4);
    expect(
      result.rows.filter((row) => row.categorySlug === "rumah-sakit")
    ).toHaveLength(2);
    expect(
      result.rows.filter((row) => row.categorySlug === "taman")
    ).toHaveLength(2);
    expect(result.categories.find((c) => c.slug === "rumah-sakit")).toMatchObject({
      eligibleCandidates: 5,
      selectedRows: 2,
    });
  });

  it("menulis CSV yang lolos validasi importer, termasuk alamat berkoma dan kutip", () => {
    const result = selectSeedRows(
      [
        categoryResult("rumah-sakit", [
          way(500, {
            name: 'Klinik "Sehat", Utama',
            amenity: "clinic",
            "addr:full": 'Jalan Melati No. 1, RT 02 "A"',
          }),
        ]),
      ],
      { maxPlaces: 5, now: NOW }
    );

    const csv = formatSeedCsv(result.rows);
    expect(csv.split("\n")[0]).toBe(
      "name,category_slug,address,latitude,longitude,source,source_url,verified_by,verified_at"
    );
    expect(csv).toContain('"Klinik ""Sehat"", Utama"');
    const validated = validateSeedCsv(csv, NOW);
    expect(validated.errors).toEqual([]);
    expect(validated.rows).toHaveLength(1);
    expect(validated.rows[0]).toMatchObject({
      name: 'Klinik "Sehat", Utama',
      address: 'Jalan Melati No. 1, RT 02 "A"',
      source: "OSM",
      verifiedBy: VERIFIED_BY_OSM,
      verifiedAt: "2026-12-21",
    });
  });
});

describe("fetchOverpassJson", () => {
  it("mencoba ulang endpoint berikutnya saat respons gagal", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("gateway error", { status: 504 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            osm3s: { timestamp_osm_base: SNAPSHOT },
            elements: [],
          }),
          { status: 200 }
        )
      );
    const sleepImpl = vi.fn(async () => {});

    const result = await fetchOverpassJson("query", {
      endpoints: ["https://a.test/overpass", "https://b.test/overpass"],
      retries: 3,
      timeoutSec: 15,
      fetchImpl,
      sleepImpl,
    });

    expect(result.endpoint).toBe("https://b.test/overpass");
    expect(result.attempts).toBe(2);
    expect(result.json.elements).toEqual([]);
    expect(sleepImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("menolak remark Overpass dan berhenti setelah batas percobaan", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({ remark: "runtime error: Query timed out", elements: [] }),
        { status: 200 }
      )
    );
    const sleepImpl = vi.fn(async () => {});

    await expect(
      fetchOverpassJson("query", {
        endpoints: ["https://a.test/overpass"],
        retries: 2,
        timeoutSec: 15,
        fetchImpl,
        sleepImpl,
      })
    ).rejects.toThrow(/Overpass gagal setelah 2 percobaan/);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sleepImpl).toHaveBeenCalledTimes(1);
  });
});

describe("parseFetchCliArgs", () => {
  it("memakai default Jakarta Barat dengan batas 100 tempat", () => {
    expect(parseFetchCliArgs([])).toEqual({
      region: "jakarta-barat",
      out: null,
      maxPlaces: 100,
      maxPerCategory: null,
      endpoint: null,
      timeoutSec: 60,
      retries: 4,
      bbox: null,
      help: false,
    });
  });

  it("menerima opsi kustom yang valid", () => {
    expect(
      parseFetchCliArgs([
        "--region",
        "jakarta-barat",
        "--bbox",
        "106.7,-6.3,106.9,-6.1",
        "--out",
        "docs/osm/custom.csv",
        "--max-places",
        "25",
        "--max-per-category",
        "5",
        "--endpoint",
        "https://overpass.example.id/api",
        "--timeout",
        "30",
        "--retries",
        "2",
      ])
    ).toMatchObject({
      region: "jakarta-barat",
      out: "docs/osm/custom.csv",
      maxPlaces: 25,
      maxPerCategory: 5,
      endpoint: "https://overpass.example.id/api",
      timeoutSec: 30,
      retries: 2,
      bbox: { minLng: 106.7, minLat: -6.3, maxLng: 106.9, maxLat: -6.1 },
    });
  });

  it("menolak argumen tidak dikenal, bbox terbalik, dan integer tidak valid", () => {
    expect(() => parseFetchCliArgs(["--hapus"])).toThrow(/tidak dikenal/);
    expect(() =>
      parseFetchCliArgs(["--bbox", "110,-6,100,-7"])
    ).toThrow(/rentang koordinat/);
    expect(() => parseFetchCliArgs(["--max-places", "0"])).toThrow(
      /bilangan bulat positif/
    );
    expect(() =>
      parseFetchCliArgs(["--endpoint", "ftp://contoh.id"])
    ).toThrow(/http atau https/);
  });
});

describe("DEFAULT_OVERPASS_ENDPOINTS", () => {
  it("memakai endpoint https yang berbeda-beda", () => {
    expect(DEFAULT_OVERPASS_ENDPOINTS.length).toBeGreaterThanOrEqual(2);
    expect(
      DEFAULT_OVERPASS_ENDPOINTS.every((endpoint) => endpoint.startsWith("https://"))
    ).toBe(true);
    expect(new Set(DEFAULT_OVERPASS_ENDPOINTS).size).toBe(
      DEFAULT_OVERPASS_ENDPOINTS.length
    );
  });
});
