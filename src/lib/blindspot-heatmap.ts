import { isMapCluster, type MapItem, type MapPlaceMarker } from "@/components/map/map-types";

export type HeatmapZoneTier = "friendly" | "limited" | "blindspot";

export type HeatmapZoneCell = {
  id: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  tier: HeatmapZoneTier;
  totalPlaces: number;
  ratedPlaces: number;
  unratedPlaces: number;
  averageScore: number | null;
  color: string;
  fillOpacity: number;
  dashed: boolean;
  label: string;
  description: string;
};

export type BlindSpotCategoryGap = {
  categoryName: string;
  total: number;
  unrated: number;
  lowScore: number;
};

export type BlindSpotAnalyticsSummary = {
  totalPlaces: number;
  ratedPlaces: number;
  unratedPlaces: number;
  lowScorePlaces: number;
  blindSpotPercent: number;
  averageScore: number | null;
  friendlyZones: number;
  limitedZones: number;
  blindSpotZones: number;
  topGapCategories: BlindSpotCategoryGap[];
  policyRecommendation: string;
};

function gridStepForZoom(zoom: number): { stepDeg: number; radiusMeters: number } {
  if (zoom <= 7) return { stepDeg: 1.2, radiusMeters: 42_000 };
  if (zoom <= 9) return { stepDeg: 0.35, radiusMeters: 14_000 };
  if (zoom <= 11) return { stepDeg: 0.1, radiusMeters: 4_500 };
  if (zoom <= 13) return { stepDeg: 0.025, radiusMeters: 1_200 };
  if (zoom <= 15) return { stepDeg: 0.008, radiusMeters: 420 };
  return { stepDeg: 0.0035, radiusMeters: 200 };
}

/**
 * Mengagregasi fasilitas pada viewport peta menjadi zona Accessibility Heat Map
 * dan metrik makro "Blind Spot" (access desert) untuk analisis kebijakan Pemda/Admin.
 */
export function computeBlindSpotHeatmap(
  items: readonly MapItem[],
  zoom: number
): {
  zones: HeatmapZoneCell[];
  summary: BlindSpotAnalyticsSummary;
} {
  const { stepDeg, radiusMeters } = gridStepForZoom(zoom);
  const places: MapPlaceMarker[] = [];
  const zones: HeatmapZoneCell[] = [];

  for (const item of items) {
    if (isMapCluster(item)) {
      // Pada zoom nasional (cluster), tampilkan zona blind-spot estimasi berbasis kepadatan titik
      zones.push({
        id: `hz-cluster-${item.id}`,
        lat: item.lat,
        lng: item.lng,
        radiusMeters: Math.min(radiusMeters * 1.4, 55_000),
        tier: "blindspot",
        totalPlaces: item.count,
        ratedPlaces: 0,
        unratedPlaces: item.count,
        averageScore: null,
        color: "#7C2D6B",
        fillOpacity: 0.22,
        dashed: true,
        label: `Cluster ${item.count.toLocaleString("id-ID")} fasilitas`,
        description:
          "Perbesar peta (zoom in) untuk melihat rincian zona ramah vs zona blind spot per kelurahan/koridor.",
      });
    } else {
      places.push(item);
    }
  }

  type Bucket = {
    key: string;
    sumLat: number;
    sumLng: number;
    total: number;
    rated: number;
    sumScore: number;
    lowScore: number;
  };

  const buckets = new Map<string, Bucket>();
  const categoryStats = new Map<
    string,
    { total: number; unrated: number; lowScore: number }
  >();

  let totalRated = 0;
  let sumAllScores = 0;
  let totalLowScore = 0;

  for (const p of places) {
    const gx = Math.floor(p.lng / stepDeg);
    const gy = Math.floor(p.lat / stepDeg);
    const key = `${gx}:${gy}`;
    const b = buckets.get(key) ?? {
      key,
      sumLat: 0,
      sumLng: 0,
      total: 0,
      rated: 0,
      sumScore: 0,
      lowScore: 0,
    };
    b.sumLat += p.lat;
    b.sumLng += p.lng;
    b.total += 1;

    const catName = p.category?.name ?? "Lainnya";
    const cStat = categoryStats.get(catName) ?? {
      total: 0,
      unrated: 0,
      lowScore: 0,
    };
    cStat.total += 1;

    if (p.score !== null) {
      b.rated += 1;
      b.sumScore += p.score;
      totalRated += 1;
      sumAllScores += p.score;
      if (p.score < 60) {
        b.lowScore += 1;
        totalLowScore += 1;
        cStat.lowScore += 1;
      }
    } else {
      cStat.unrated += 1;
    }

    buckets.set(key, b);
    categoryStats.set(catName, cStat);
  }

  let friendlyZones = 0;
  let limitedZones = 0;
  let blindSpotZones = 0;

  for (const b of buckets.values()) {
    const avgScore =
      b.rated > 0 ? Math.round((b.sumScore / b.rated) * 10) / 10 : null;
    const unrated = b.total - b.rated;

    let tier: HeatmapZoneTier;
    let color: string;
    let fillOpacity: number;
    let dashed: boolean;
    let label: string;
    let description: string;

    if (avgScore === null || avgScore < 40) {
      tier = "blindspot";
      color = "#7C2D6B";
      fillOpacity = 0.28;
      dashed = true;
      blindSpotZones += 1;
      label =
        avgScore === null
          ? `Blind Spot / Access Desert (${b.total} fasilitas)`
          : `Zona Merah — Skor ${Math.round(avgScore)}/100`;
      description =
        avgScore === null
          ? `${unrated} fasilitas di zona ini belum memiliki data aksesibilitas sama sekali. Prioritas survei & audit Pemda.`
          : `Rata-rata skor sangat rendah (${Math.round(avgScore)}/100). Prioritas tinggi perbaikan ramp, toilet, atau guiding block.`;
    } else if (avgScore < 60) {
      tier = "limited";
      color = "#B33A08";
      fillOpacity = 0.24;
      dashed = false;
      limitedZones += 1;
      label = `Zona Perlu Perhatian — Skor ${Math.round(avgScore)}/100`;
      description = `${b.rated} dari ${b.total} fasilitas dinilai dengan skor terbatas (${Math.round(avgScore)}/100).`;
    } else {
      tier = "friendly";
      color = "#0B7A62";
      fillOpacity = 0.24;
      dashed = false;
      friendlyZones += 1;
      label = `Zona Ramah Disabilitas — Skor ${Math.round(avgScore)}/100`;
      description = `${b.rated} dari ${b.total} fasilitas dinilai dengan rata-rata ${Math.round(avgScore)}/100.`;
    }

    zones.push({
      id: `hz-${b.key}`,
      lat: b.sumLat / b.total,
      lng: b.sumLng / b.total,
      radiusMeters,
      tier,
      totalPlaces: b.total,
      ratedPlaces: b.rated,
      unratedPlaces: unrated,
      averageScore: avgScore,
      color,
      fillOpacity,
      dashed,
      label,
      description,
    });
  }

  const totalPlaces = places.length;
  const unratedPlaces = totalPlaces - totalRated;
  const blindSpotPercent =
    totalPlaces > 0
      ? Math.round(((unratedPlaces + totalLowScore) / totalPlaces) * 100)
      : 0;
  const averageScore =
    totalRated > 0
      ? Math.round((sumAllScores / totalRated) * 10) / 10
      : null;

  const topGapCategories: BlindSpotCategoryGap[] = Array.from(
    categoryStats.entries()
  )
    .map(([categoryName, s]) => ({
      categoryName,
      total: s.total,
      unrated: s.unrated,
      lowScore: s.lowScore,
    }))
    .filter((c) => c.unrated > 0 || c.lowScore > 0)
    .sort((a, b) => b.unrated + b.lowScore - (a.unrated + a.lowScore))
    .slice(0, 3);

  let policyRecommendation =
    "Perbesar peta ke tingkat kota/kecamatan untuk melihat analisis blind spot fasilitas publik.";
  if (totalPlaces > 0) {
    if (topGapCategories.length > 0) {
      const top = topGapCategories[0];
      policyRecommendation =
        unratedPlaces === totalPlaces
          ? `100% dari ${totalPlaces} fasilitas di area ini masih berupa Blind Spot (belum teraudit). Prioritaskan survei awal pada kategori ${top.categoryName} (${top.unrated} titik).`
          : `${blindSpotPercent}% area ini tergolong Blind Spot / skor terbatas. Prioritaskan perbaikan & audit anggaran pada kategori ${top.categoryName} (${top.lowScore} skor rendah, ${top.unrated} belum terdata).`;
    } else {
      policyRecommendation = `Area ini memiliki cakupan aksesibilitas baik (rata-rata ${averageScore}/100). Pertahankan pemeliharaan rutin fasilitas.`;
    }
  }

  return {
    zones,
    summary: {
      totalPlaces,
      ratedPlaces: totalRated,
      unratedPlaces,
      lowScorePlaces: totalLowScore,
      blindSpotPercent,
      averageScore,
      friendlyZones,
      limitedZones,
      blindSpotZones,
      topGapCategories,
      policyRecommendation,
    },
  };
}
