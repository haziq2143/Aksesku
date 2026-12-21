import { describe, expect, it } from "vitest";
import {
  declutterMapItems,
  getDeclutterPolicyForZoom,
} from "@/components/map/map-declutter";
import type { MapPlaceMarker } from "@/components/map/map-types";

function makePlace(
  id: string,
  slug: string,
  score: number | null,
  lat: number,
  lng: number
): MapPlaceMarker {
  return {
    id,
    name: `Tempat ${id}`,
    category: { slug, name: slug },
    lat,
    lng,
    score,
    label_key: score === null ? "unavailable" : "very_accessible",
    label: score === null ? "Data belum tersedia" : "Sangat aksesibel",
    color: score === null ? "#455A64" : "#0B7A62",
    icon: score === null ? "circle-help" : "circle-check",
    data_limited: score === null,
    contributor_count: score === null ? 0 : 2,
  };
}

describe("decluttering pin peta ala Google Maps", () => {
  it("mengurangi kepadatan pada zoom menengah dan membuka label pada zoom dekat", () => {
    const z12 = getDeclutterPolicyForZoom(12);
    const z16 = getDeclutterPolicyForZoom(16);
    const z18 = getDeclutterPolicyForZoom(18);

    expect(z12.minDistancePx).toBeGreaterThan(z16.minDistancePx);
    expect(z12.maxVisible).toBeLessThan(z16.maxVisible);
    expect(z12.showLabels).toBe(false);
    expect(z16.showLabels).toBe(true);
    expect(z18.maxVisible).toBeGreaterThan(z16.maxVisible);
  });

  it("menyaring pin bertumpuk dan memprioritaskan tempat berskor serta rumah sakit", () => {
    const worship = makePlace("w", "tempat-ibadah", null, 0, 0);
    const hospital = makePlace("h", "rumah-sakit", null, 5, 5);
    const rated = makePlace("r", "taman", 82, 8, 8);

    const { visibleItems, hiddenCount } = declutterMapItems({
      items: [worship, hospital, rated],
      zoom: 14,
      selectedId: null,
      project: (lat, lng) => ({ x: lat, y: lng }),
    });

    expect(visibleItems.map((i) => i.id)).toEqual(["r"]);
    expect(hiddenCount).toBe(2);

    const unratedOnly = declutterMapItems({
      items: [worship, hospital],
      zoom: 14,
      selectedId: null,
      project: (lat, lng) => ({ x: lat, y: lng }),
    });

    expect(unratedOnly.visibleItems.map((i) => i.id)).toEqual(["h"]);
  });

  it("selalu mempertahankan pin terpilih dan cluster", () => {
    const a = makePlace("a", "rumah-sakit", 90, 10, 10);
    const b = makePlace("b", "tempat-ibadah", null, 11, 11);
    const cluster = { kind: "cluster" as const, id: "c1", lat: 0, lng: 0, count: 15 };

    const { visibleItems } = declutterMapItems({
      items: [cluster, a, b],
      zoom: 12,
      selectedId: "b",
      project: (lat, lng) => ({ x: lat, y: lng }),
    });

    expect(visibleItems.map((i) => i.id)).toEqual(["c1", "b"]);
  });
});
