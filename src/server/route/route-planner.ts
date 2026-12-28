import { roundScore, getScoreLabel, type ProfileApiCode, type ScoreLabelToken } from "@/config/scoring";
import {
  applyIssuePenaltyToScore,
  calculateActiveIssuePenalty,
  type IssueCategoryApiCode,
  type IssueSeverityCode,
} from "@/config/issues";
import { haversineDistanceMeters } from "@/server/moderation/geo";

export type RouteIssueNotice = {
  id: string;
  placeId: string;
  placeName: string;
  category: IssueCategoryApiCode;
  categoryLabel: string;
  severity: "critical" | "moderate";
  severityLabel: string;
  title: string;
  description: string;
  lat: number;
  lng: number;
};

export type RouteStopInput = {
  id: string;
  name: string;
  categoryName: string;
  address: string | null;
  lat: number;
  lng: number;
  baseScore: number | null;
  completeness: number;
  contributorCount: number;
  isOrigin?: boolean;
  activeIssues: Array<{
    id: string;
    category: IssueCategoryApiCode;
    categoryLabel: string;
    severity: IssueSeverityCode;
    severityLabel: string;
    title: string;
    description: string;
  }>;
  problemItemLabels?: string[];
};

export type RouteSegmentResult = {
  index: number;
  fromPlaceId: string;
  fromName: string;
  toPlaceId: string;
  toName: string;
  distanceMeters: number;
  estimatedWalkMinutes: number;
  status: "clear" | "caution" | "barrier";
  corridorIssues: RouteIssueNotice[];
  summary: string;
};

export type RouteBottleneck = {
  code:
    | "STOP_ACTIVE_ALERT"
    | "STOP_LOW_SCORE"
    | "CORRIDOR_BARRIER"
    | "STOP_UNVERIFIED";
  severity: "critical" | "moderate" | "info";
  targetName: string;
  message: string;
};

export type EvaluatedRouteStop = {
  order: number;
  id: string;
  name: string;
  categoryName: string;
  address: string | null;
  lat: number;
  lng: number;
  baseScore: number | null;
  effectiveScore: number | null;
  issuePenalty: number;
  labelToken: ScoreLabelToken;
  activeIssuesCount: number;
  problemItemLabels: string[];
  isOrigin?: boolean;
};

export type ChainOfBarriersResult = {
  profile: ProfileApiCode;
  routeScore: number | null;
  routeLabel: ScoreLabelToken;
  weakestStopScore: number | null;
  weakestStopName: string | null;
  totalDistanceMeters: number;
  totalWalkMinutes: number;
  stops: EvaluatedRouteStop[];
  segments: RouteSegmentResult[];
  bottlenecks: RouteBottleneck[];
  corridorAlerts: RouteIssueNotice[];
};

/**
 * Menghitung jarak terdekat (meter) dari sebuah titik P ke segmen garis A–B
 * menggunakan proyeksi lokal datar (akurat untuk skala kota).
 */
export function pointToSegmentDistanceMeters(
  pointLat: number,
  pointLng: number,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): number {
  const meanLatRad = (((aLat + bLat) / 2) * Math.PI) / 180;
  const metersPerDegLat = 111_132;
  const metersPerDegLng = 111_320 * Math.cos(meanLatRad);

  const ax = 0;
  const ay = 0;
  const bx = (bLng - aLng) * metersPerDegLng;
  const by = (bLat - aLat) * metersPerDegLat;
  const px = (pointLng - aLng) * metersPerDegLng;
  const py = (pointLat - aLat) * metersPerDegLat;

  const abx = bx - ax;
  const aby = by - ay;
  const abLenSq = abx * abx + aby * aby;
  if (abLenSq === 0) {
    return Math.hypot(px, py);
  }

  const t = Math.max(0, Math.min(1, (px * abx + py * aby) / abLenSq));
  const projX = ax + t * abx;
  const projY = ay + t * aby;
  return Math.round(Math.hypot(px - projX, py - projY));
}

export const CORRIDOR_BUFFER_METERS = 250;
// Kecepatan jalan kaki aman inklusif ~60 m/menit (3,6 km/jam)
const WALK_METERS_PER_MINUTE = 60;

export function evaluateAccessibilityChain(input: {
  profile: ProfileApiCode;
  stops: readonly RouteStopInput[];
  corridorCandidates: readonly RouteIssueNotice[];
  segmentDistancesMeters?: readonly number[];
}): ChainOfBarriersResult {
  const stopIds = new Set(input.stops.map((s) => s.id));
  const bottlenecks: RouteBottleneck[] = [];

  const evaluatedStops: EvaluatedRouteStop[] = input.stops.map((stop, idx) => {
    const penalty = calculateActiveIssuePenalty(stop.activeIssues);
    const effectiveRaw = applyIssuePenaltyToScore(stop.baseScore, penalty);
    const effectiveScore =
      effectiveRaw === null ? null : roundScore(effectiveRaw);
    const labelToken = getScoreLabel(effectiveScore);

    if (stop.activeIssues.length > 0) {
      const hasCritical = stop.activeIssues.some(
        (i) => i.severity === "CRITICAL"
      );
      bottlenecks.push({
        code: "STOP_ACTIVE_ALERT",
        severity: hasCritical ? "critical" : "moderate",
        targetName: stop.name,
        message: `Titik ${idx + 1} (${stop.name}) memiliki ${
          stop.activeIssues.length
        } hambatan sementara aktif: ${stop.activeIssues[0].title}.`,
      });
    } else if (stop.isOrigin) {
      // Titik awal GPS pengguna bukan fasilitas publik yang perlu diaudit skornya.
    } else if (effectiveScore === null) {
      bottlenecks.push({
        code: "STOP_UNVERIFIED",
        severity: "info",
        targetName: stop.name,
        message: `Titik ${idx + 1} (${stop.name}) belum memiliki data skor aksesibilitas — perlu verifikasi di lapangan.`,
      });
    } else if (effectiveScore < 60) {
      bottlenecks.push({
        code: "STOP_LOW_SCORE",
        severity: effectiveScore < 40 ? "critical" : "moderate",
        targetName: stop.name,
        message: `Titik ${idx + 1} (${stop.name}) berisiko menjadi hambatan utama karena skor efektifnya ${effectiveScore}/100 (${labelToken.label}).`,
      });
    }

    return {
      order: idx + 1,
      id: stop.id,
      name: stop.name,
      categoryName: stop.categoryName,
      address: stop.address,
      lat: stop.lat,
      lng: stop.lng,
      baseScore: stop.baseScore === null ? null : roundScore(stop.baseScore),
      effectiveScore,
      issuePenalty: penalty,
      labelToken,
      activeIssuesCount: stop.activeIssues.length,
      problemItemLabels: stop.problemItemLabels ?? [],
      ...(stop.isOrigin ? { isOrigin: true } : {}),
    };
  });

  const segments: RouteSegmentResult[] = [];
  const allCorridorAlertMap = new Map<string, RouteIssueNotice>();
  let totalDistanceMeters = 0;

  for (let i = 0; i < evaluatedStops.length - 1; i += 1) {
    const from = evaluatedStops[i];
    const to = evaluatedStops[i + 1];
    const distanceMeters = Math.max(
      1,
      Math.round(
        input.segmentDistancesMeters?.[i] ??
          haversineDistanceMeters(from.lat, from.lng, to.lat, to.lng)
      )
    );
    totalDistanceMeters += distanceMeters;

    const corridorIssues = input.corridorCandidates.filter((cand) => {
      // Hindari dobel antara stop sendiri kecuali kategori jalur jalan/penyeberangan
      if (stopIds.has(cand.placeId) && cand.category !== "crossing_or_path") {
        return false;
      }
      const dist = pointToSegmentDistanceMeters(
        cand.lat,
        cand.lng,
        from.lat,
        from.lng,
        to.lat,
        to.lng
      );
      return dist <= CORRIDOR_BUFFER_METERS;
    });

    for (const issue of corridorIssues) {
      allCorridorAlertMap.set(issue.id, issue);
    }

    const hasCriticalCorridor = corridorIssues.some(
      (c) => c.severity === "critical"
    );
    const hasModerateCorridor = corridorIssues.some(
      (c) => c.severity === "moderate"
    );
    const endpointLow =
      (from.effectiveScore !== null && from.effectiveScore < 60) ||
      (to.effectiveScore !== null && to.effectiveScore < 60);

    let status: RouteSegmentResult["status"] = "clear";
    if (hasCriticalCorridor) {
      status = "barrier";
    } else if (hasModerateCorridor || endpointLow) {
      status = "caution";
    }

    if (corridorIssues.length > 0) {
      bottlenecks.push({
        code: "CORRIDOR_BARRIER",
        severity: hasCriticalCorridor ? "critical" : "moderate",
        targetName: `${from.name} ke ${to.name}`,
        message: `Jalur penghubung ${from.name} ke ${to.name} melewati koridor dengan hambatan: ${corridorIssues[0].title} (${corridorIssues[0].placeName}).`,
      });
    }

    const summary =
      corridorIssues.length > 0
        ? `Perhatian di jalur penghubung: ${corridorIssues[0].title} (${corridorIssues[0].placeName}).`
        : status === "caution"
          ? `Salah satu titik di segmen ini memiliki skor aksesibilitas terbatas.`
          : `Tidak ada laporan hambatan koridor dalam radius ${CORRIDOR_BUFFER_METERS} m dari jalur.`;

    segments.push({
      index: i + 1,
      fromPlaceId: from.id,
      fromName: from.name,
      toPlaceId: to.id,
      toName: to.name,
      distanceMeters,
      estimatedWalkMinutes: Math.max(
        1,
        Math.round(distanceMeters / WALK_METERS_PER_MINUTE)
      ),
      status,
      corridorIssues,
      summary,
    });
  }

  // Hitung Skor Rute Total berbasis Rantai Terlemah (Weakest-Link Chain Model)
  const scoredStops = evaluatedStops.filter(
    (s): s is EvaluatedRouteStop & { effectiveScore: number } =>
      s.effectiveScore !== null
  );

  let routeScore: number | null = null;
  let weakestStopScore: number | null = null;
  let weakestStopName: string | null = null;

  if (scoredStops.length > 0) {
    let minStop = scoredStops[0];
    let sum = 0;
    for (const s of scoredStops) {
      sum += s.effectiveScore;
      if (s.effectiveScore < minStop.effectiveScore) {
        minStop = s;
      }
    }
    weakestStopScore = minStop.effectiveScore;
    weakestStopName = minStop.name;

    const avg = sum / scoredStops.length;
    const blended = minStop.effectiveScore * 0.55 + avg * 0.45;
    const corridorPenalty = Math.min(
      30,
      Array.from(allCorridorAlertMap.values()).reduce(
        (acc, issue) => acc + (issue.severity === "critical" ? 15 : 7),
        0
      )
    );
    const capped = Math.min(blended, minStop.effectiveScore + 15);
    routeScore = Math.max(0, roundScore(capped - corridorPenalty));
  }

  const severityOrder: Record<RouteBottleneck["severity"], number> = {
    critical: 0,
    moderate: 1,
    info: 2,
  };
  bottlenecks.sort(
    (a, b) => severityOrder[a.severity] - severityOrder[b.severity]
  );

  return {
    profile: input.profile,
    routeScore,
    routeLabel: getScoreLabel(routeScore),
    weakestStopScore,
    weakestStopName,
    totalDistanceMeters,
    totalWalkMinutes: Math.max(
      1,
      Math.round(totalDistanceMeters / WALK_METERS_PER_MINUTE)
    ),
    stops: evaluatedStops,
    segments,
    bottlenecks,
    corridorAlerts: Array.from(allCorridorAlertMap.values()),
  };
}
