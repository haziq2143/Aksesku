import { describe, expect, it } from "vitest";
import { computeBlindSpotHeatmap } from "@/lib/blindspot-heatmap";
import type { MapPlaceMarker } from "@/components/map/map-types";

const FIXTURE_MARKERS: MapPlaceMarker[] = [
  {
    id: "p1",
    name: "RS Kurnia Cilegon",
    category: { slug: "rumah-sakit", name: "Rumah sakit dan puskesmas" },
    lat: -6.0175,
    lng: 106.0521,
    score: 84,
    label_key: "very_accessible",
    label: "Sangat aksesibel",
    color: "#0B7A62",
    icon: "circle-check",
    data_limited: false,
    contributor_count: 3,
  },
  {
    id: "p2",
    name: "Pasar Kelapa",
    category: { slug: "pusat-belanja", name: "Pasar dan pusat perbelanjaan" },
    lat: -6.055,
    lng: 106.085,
    score: null,
    label_key: "unavailable",
    label: "Data belum tersedia",
    color: "#455A64",
    icon: "circle-help",
    data_limited: true,
    contributor_count: 0,
  },
  {
    id: "p3",
    name: "Ramayana Cilegon",
    category: { slug: "pusat-belanja", name: "Pasar dan pusat perbelanjaan" },
    lat: -6.056,
    lng: 106.086,
    score: null,
    label_key: "unavailable",
    label: "Data belum tersedia",
    color: "#455A64",
    icon: "circle-help",
    data_limited: true,
    contributor_count: 0,
  },
];

describe("Accessibility Heat Map & Blind Spot Analytics", () => {
  it("memisahkan zona ramah (>=60) dan zona blind spot (tanpa data / <40)", () => {
    const { zones, summary } = computeBlindSpotHeatmap(FIXTURE_MARKERS, 13);

    expect(zones).toHaveLength(2);
    expect(summary.friendlyZones).toBe(1);
    expect(summary.blindSpotZones).toBe(1);
    expect(summary.blindSpotPercent).toBe(67);
    expect(summary.topGapCategories[0]?.categoryName).toBe(
      "Pasar dan pusat perbelanjaan"
    );
    expect(summary.policyRecommendation).toContain("Pasar dan pusat perbelanjaan");
  });
});
