import { isMapCluster, type MapItem, type MapPlaceMarker } from "./map-types";

export type DeclutterPolicy = {
  /** Jarak minimum antar pusat pin dalam piksel layar agar tidak bertumpuk. */
  minDistancePx: number;
  /** Batas maksimum pin individual yang dirender serentak di satu viewport. */
  maxVisible: number;
  /** Apakah label nama pendek boleh tampil di samping pin. */
  showLabels: boolean;
};

const CATEGORY_PRIORITY: Record<string, number> = {
  "rumah-sakit": 800,
  stasiun: 700,
  kampus: 600,
  "kantor-layanan": 500,
  perpustakaan: 450,
  "pusat-belanja": 400,
  taman: 350,
  "tempat-ibadah": 300,
};

/**
 * Aturan kepadatan pin progresif ala Google Maps:
 * zoom menengah hanya menampilkan fasilitas penting & tempat berskor dengan jarak
 * antar pin lega; zoom dekat membuka lebih banyak titik + label nama singkat.
 */
export function getDeclutterPolicyForZoom(zoom: number): DeclutterPolicy {
  if (zoom <= 12) return { minDistancePx: 72, maxVisible: 18, showLabels: false };
  if (zoom === 13) return { minDistancePx: 62, maxVisible: 26, showLabels: false };
  if (zoom === 14) return { minDistancePx: 54, maxVisible: 36, showLabels: false };
  if (zoom === 15) return { minDistancePx: 46, maxVisible: 48, showLabels: false };
  if (zoom === 16) return { minDistancePx: 38, maxVisible: 65, showLabels: true };
  if (zoom === 17) return { minDistancePx: 32, maxVisible: 85, showLabels: true };
  return { minDistancePx: 26, maxVisible: 120, showLabels: true };
}

export function getPlaceDisplayPriority(
  place: MapPlaceMarker,
  selectedId: string | null
): number {
  if (place.id === selectedId) return 10_000;
  const ratedBoost = place.score !== null ? 5_000 + Math.round(place.score) : 0;
  const categoryBoost = CATEGORY_PRIORITY[place.category?.slug ?? ""] ?? 200;
  return ratedBoost + categoryBoost;
}

export type Point2D = { x: number; y: number };

/**
 * Menyaring item peta agar tidak bertumpuk secara visual pada koordinat piksel layar.
 * Cluster selalu dipertahankan. Pin terpilih & tempat berskor selalu diprioritaskan.
 */
export function declutterMapItems(input: {
  items: readonly MapItem[];
  zoom: number;
  selectedId: string | null;
  project: (lat: number, lng: number) => Point2D;
}): {
  visibleItems: MapItem[];
  hiddenCount: number;
  showLabels: boolean;
} {
  const policy = getDeclutterPolicyForZoom(input.zoom);
  const clusters: MapItem[] = [];
  const candidates: Array<{
    place: MapPlaceMarker;
    point: Point2D;
    priority: number;
  }> = [];

  for (const item of input.items) {
    if (isMapCluster(item)) {
      clusters.push(item);
      continue;
    }
    candidates.push({
      place: item,
      point: input.project(item.lat, item.lng),
      priority: getPlaceDisplayPriority(item, input.selectedId),
    });
  }

  candidates.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.place.name.localeCompare(b.place.name, "id");
  });

  const minDistSq = policy.minDistancePx * policy.minDistancePx;
  const accepted: Array<{ place: MapPlaceMarker; point: Point2D }> = [];

  for (const candidate of candidates) {
    const isSelected = candidate.place.id === input.selectedId;
    if (!isSelected) {
      if (accepted.length >= policy.maxVisible) continue;
      let collides = false;
      for (const kept of accepted) {
        const dx = candidate.point.x - kept.point.x;
        const dy = candidate.point.y - kept.point.y;
        if (dx * dx + dy * dy < minDistSq) {
          collides = true;
          break;
        }
      }
      if (collides) continue;
    }
    accepted.push({ place: candidate.place, point: candidate.point });
  }

  return {
    visibleItems: [...clusters, ...accepted.map((entry) => entry.place)],
    hiddenCount: Math.max(0, candidates.length - accepted.length),
    showLabels: policy.showLabels,
  };
}
