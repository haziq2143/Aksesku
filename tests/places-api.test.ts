import { describe, expect, it } from "vitest";
import {
  parsePlacesQuery,
  toPlaceMarker,
} from "@/server/places/places-query-schema";

describe("GET /api/places query validation", () => {
  it("defaults to wheelchair profile and limit 100 when empty", () => {
    const res = parsePlacesQuery(new URLSearchParams());
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.profile).toBe("wheelchair");
      expect(res.data.profileCode).toBe("WHEELCHAIR");
      expect(res.data.limit).toBe(100);
      expect(res.data.bbox).toBeUndefined();
    }
  });

  it("accepts valid profile, q, category, min_score, bbox, and limit", () => {
    const params = new URLSearchParams({
      profile: "BLIND",
      q: "  Contoh  ",
      category: "rumah-sakit",
      min_score: "60",
      bbox: "108.30,-6.35,108.35,-6.30",
      limit: "25",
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
      expect(res.data.limit).toBe(25);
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

  it("rejects out-of-range min_score and limit", () => {
    const resScore = parsePlacesQuery(new URLSearchParams({ min_score: "120" }));
    expect(resScore.ok).toBe(false);

    const resLimit = parsePlacesQuery(new URLSearchParams({ limit: "500" }));
    expect(resLimit.ok).toBe(false);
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
