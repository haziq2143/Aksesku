import { describe, expect, it } from "vitest";
import {
  CLUSTER_MAX_ZOOM,
  clusterStepForZoom,
  isMapCluster,
  parsePlacesQuery,
  toPlaceMarker,
} from "@/server/places/places-query-schema";
import {
  computePlaceNameSimilarity,
  pickBestPlaceSuggestion,
  tokenizePlaceSearchQuery,
} from "@/server/places/list-places";

describe("GET /api/places query validation", () => {
  it("defaults to wheelchair profile and limit 100 when empty", () => {
    const res = parsePlacesQuery(new URLSearchParams());
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.profile).toBe("wheelchair");
      expect(res.data.profileCode).toBe("WHEELCHAIR");
      expect(res.data.limit).toBe(100);
      expect(res.data.bbox).toBeUndefined();
      expect(res.data.zoom).toBeUndefined();
      expect(res.data.page).toBe(1);
      expect(res.data.pageSize).toBe(20);
    }
  });

  it("accepts valid profile, q, category, min_score, bbox, zoom, limit, and pagination", () => {
    const params = new URLSearchParams({
      profile: "BLIND",
      q: "  Contoh  ",
      category: "rumah-sakit",
      min_score: "60",
      bbox: "108.30,-6.35,108.35,-6.30",
      zoom: "11",
      limit: "25",
      page: "3",
      pageSize: "50",
    });
    const res = parsePlacesQuery(params);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.profile).toBe("blind");
      expect(res.data.profileCode).toBe("BLIND");
      expect(res.data.q).toBe("Contoh");
      expect(res.data.category).toBe("rumah-sakit");
      expect(res.data.minScore).toBe(60);
      expect(res.data.bbox).toEqual({
        minLng: 108.3,
        minLat: -6.35,
        maxLng: 108.35,
        maxLat: -6.3,
      });
      expect(res.data.zoom).toBe(11);
      expect(res.data.limit).toBe(25);
      expect(res.data.page).toBe(3);
      expect(res.data.pageSize).toBe(50);
    }
  });

  it("rejects unknown profile", () => {
    const res = parsePlacesQuery(new URLSearchParams({ profile: "sensory" }));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.fieldErrors.profile).toBeDefined();
    }
  });

  it("rejects malformed or inverted bbox", () => {
    const invalidBboxes = [
      "108.3,-6.3,108.4", // only 3 numbers
      "108.4,-6.3,108.3,-6.2", // minLng > maxLng
      "108.3,-6.2,108.4,-6.3", // minLat > maxLat
      "-181,-6.3,108.4,-6.2", // lng out of range
      "108.3,-95,108.4,-6.2", // lat out of range
      "abc,-6.3,108.4,-6.2", // non-numeric
    ];

    for (const bbox of invalidBboxes) {
      const res = parsePlacesQuery(new URLSearchParams({ bbox }));
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.fieldErrors.bbox).toBeDefined();
      }
    }
  });

  it("rejects out-of-range min_score, limit, zoom, and pagination", () => {
    const resScore = parsePlacesQuery(new URLSearchParams({ min_score: "120" }));
    expect(resScore.ok).toBe(false);

    const resLimit = parsePlacesQuery(new URLSearchParams({ limit: "501" }));
    expect(resLimit.ok).toBe(false);
    expect(parsePlacesQuery(new URLSearchParams({ limit: "500" })).ok).toBe(
      true
    );

    for (const zoom of ["-1", "20", "5.5", "abc"]) {
      const resZoom = parsePlacesQuery(new URLSearchParams({ zoom }));
      expect(resZoom.ok).toBe(false);
      if (!resZoom.ok) expect(resZoom.fieldErrors.zoom).toBeDefined();
    }

    expect(parsePlacesQuery(new URLSearchParams({ page: "0" })).ok).toBe(false);
    expect(
      parsePlacesQuery(new URLSearchParams({ pageSize: "101" })).ok
    ).toBe(false);
    expect(
      parsePlacesQuery(new URLSearchParams({ page: "2", pageSize: "100" })).ok
    ).toBe(true);
  });

  it("menokenisasi kata pencarian dengan tanda hubung dan duplikat (mis. 'alun alun' -> ['alun'])", () => {
    expect(tokenizePlaceSearchQuery("alun alun")).toEqual(["alun"]);
    expect(tokenizePlaceSearchQuery("Alun-Alun Cilegon")).toEqual([
      "Alun",
      "Cilegon",
    ]);
    expect(tokenizePlaceSearchQuery("  rsud, kota/cilegon  ")).toEqual([
      "rsud",
      "kota",
      "cilegon",
    ]);
    expect(tokenizePlaceSearchQuery("   ")).toEqual([]);
  });

  it("menyarankan tempat mirip untuk typo/salah dengar STT dan mengembalikan null bila tidak mirip", () => {
    const candidates = [
      { id: "p1", name: "Alun-Alun Cilegon" },
      { id: "p2", name: "Stasiun Cilegon" },
      { id: "p3", name: "RS Kurnia Cilegon" },
    ];

    expect(computePlaceNameSimilarity("alum alun", "Alun-Alun Cilegon")).toBeGreaterThanOrEqual(0.75);
    expect(pickBestPlaceSuggestion("alum alun", candidates)).toMatchObject({
      id: "p1",
      name: "Alun-Alun Cilegon",
    });
    expect(pickBestPlaceSuggestion("stasiung cilegon", candidates)).toMatchObject({
      id: "p2",
      name: "Stasiun Cilegon",
    });
    expect(pickBestPlaceSuggestion("rs kurniaa", candidates)).toMatchObject({
      id: "p3",
      name: "RS Kurnia Cilegon",
    });
    // Tidak mirip sama sekali -> tidak boleh tampilkan Did You Mean
    expect(pickBestPlaceSuggestion("kopi kenangan", candidates)).toBeNull();
    expect(pickBestPlaceSuggestion("xyzabc", candidates)).toBeNull();
  });
});

describe("cluster helpers", () => {
  it("menghitung ukuran sel grid yang mengecil 2x per level zoom", () => {
    expect(clusterStepForZoom(0)).toBe(180);
    expect(clusterStepForZoom(5)).toBeCloseTo(5.625, 10);
    expect(clusterStepForZoom(9)).toBeCloseTo(0.3515625, 10);
    expect(clusterStepForZoom(6)).toBeCloseTo(clusterStepForZoom(5) / 2, 10);
    expect(CLUSTER_MAX_ZOOM).toBe(11);
  });

  it("membedakan marker individual dan cluster", () => {
    const marker = toPlaceMarker({
      id: "p1",
      name: "Puskesmas Sukamaju",
      latitude: -6.3274,
      longitude: 108.3249,
      category: { slug: "rumah-sakit", name: "Rumah sakit dan puskesmas" },
      scoreRecord: null,
    });
    const cluster = {
      kind: "cluster" as const,
      id: "cluster:1:2",
      lat: -6.3,
      lng: 106.8,
      count: 42,
    };
    expect(isMapCluster(marker)).toBe(false);
    expect(isMapCluster(cluster)).toBe(true);
    expect(cluster.count).toBe(42);
  });
});

describe("PlaceMarker FR-11 response shape", () => {
  it("returns unavailable with score=null and data_limited=true when PlaceScore is missing", () => {
    const marker = toPlaceMarker({
      id: "cm4place_1",
      name: "Tempat Contoh 1",
      latitude: -6.3274,
      longitude: 108.3249,
      category: { slug: "rumah-sakit", name: "Rumah sakit dan puskesmas" },
      scoreRecord: null,
    });

    expect(marker).toEqual({
      id: "cm4place_1",
      name: "Tempat Contoh 1",
      category: { slug: "rumah-sakit", name: "Rumah sakit dan puskesmas" },
      lat: -6.3274,
      lng: 108.3249,
      score: null,
      label_key: "unavailable",
      label: "Data belum tersedia",
      color: "#455A64",
      icon: "circle-help",
      data_limited: true,
      contributor_count: 0,
    });

    // Strict FR-11 key check (no leaked address/email/status/source)
    expect(Object.keys(marker).sort()).toEqual([
      "category",
      "color",
      "contributor_count",
      "data_limited",
      "icon",
      "id",
      "label",
      "label_key",
      "lat",
      "lng",
      "name",
      "score",
    ]);
  });

  it("maps scored place with sufficient data and preserves score label when data_limited=true", () => {
    const fullMarker = toPlaceMarker({
      id: "cm4place_2",
      name: "Tempat Contoh 2",
      latitude: -6.33,
      longitude: 108.32,
      category: { slug: "kampus", name: "Kampus dan sekolah" },
      scoreRecord: {
        score: 82.456,
        completeness: 0.88,
        contributorCount: 4,
      },
    });

    expect(fullMarker.score).toBe(82.46);
    expect(fullMarker.label_key).toBe("very_accessible");
    expect(fullMarker.color).toBe("#0B7A62");
    expect(fullMarker.icon).toBe("circle-check");
    expect(fullMarker.data_limited).toBe(false);
    expect(fullMarker.contributor_count).toBe(4);

    // Scored place with only 1 contributor keeps its score label + sets data_limited=true
    const limitedMarker = toPlaceMarker({
      id: "cm4place_3",
      name: "Tempat Contoh 3",
      latitude: -6.32,
      longitude: 108.33,
      category: { slug: "taman", name: "Taman dan ruang terbuka" },
      scoreRecord: {
        score: 65,
        completeness: 0.5,
        contributorCount: 1,
      },
    });

    expect(limitedMarker.score).toBe(65);
    expect(limitedMarker.label_key).toBe("fairly_accessible");
    expect(limitedMarker.data_limited).toBe(true);
  });
});
