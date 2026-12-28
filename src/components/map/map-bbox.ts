export type RawBounds = {
  west: number;
  south: number;
  east: number;
  north: number;
};

const WORLD_BBOX = "-180.00000,-90.00000,180.00000,90.00000";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatCoord(value: number): string {
  const normalized = value === 0 ? 0 : value;
  const formatted = normalized.toFixed(5);
  return formatted === "-0.00000" ? "0.00000" : formatted;
}

/**
 * Membatasi bounding box Leaflet ke rentang WGS84 valid (`[-180, 180]` untuk
 * bujur dan `[-90, 90]` untuk lintang) agar zoom out lebar tidak memicu HTTP 400
 * pada validasi backend `GET /api/places`.
 */
export function formatClampedBbox(bounds: RawBounds): string {
  const values = [bounds.west, bounds.south, bounds.east, bounds.north];
  if (values.some((v) => !Number.isFinite(v))) {
    return WORLD_BBOX;
  }

  const clampedSouth = clamp(bounds.south, -90, 90);
  const clampedNorth = clamp(bounds.north, -90, 90);
  const minLat = Math.min(clampedSouth, clampedNorth);
  const maxLat = Math.max(clampedSouth, clampedNorth);

  let minLng: number;
  let maxLng: number;
  if (Math.abs(bounds.east - bounds.west) >= 360) {
    minLng = -180;
    maxLng = 180;
  } else {
    const clampedWest = clamp(bounds.west, -180, 180);
    const clampedEast = clamp(bounds.east, -180, 180);
    minLng = Math.min(clampedWest, clampedEast);
    maxLng = Math.max(clampedWest, clampedEast);
  }

  return [minLng, minLat, maxLng, maxLat].map(formatCoord).join(",");
}

/** Batas geografis tampilan awal peta (seluruh Indonesia). */
export const INDONESIA_BOUNDS = {
  west: 94.77,
  south: -11.21,
  east: 141.02,
  north: 6.27,
} as const;

/** Bbox siap kirim ke `GET /api/places` untuk tampilan awal. */
export const INDONESIA_BBOX = formatClampedBbox(INDONESIA_BOUNDS);

/** Bentuk LatLngBounds Leaflet `[[south, west], [north, east]]`. */
export const INDONESIA_LATLNG_BOUNDS: [[number, number], [number, number]] = [
  [INDONESIA_BOUNDS.south, INDONESIA_BOUNDS.west],
  [INDONESIA_BOUNDS.north, INDONESIA_BOUNDS.east],
];

/** Zoom awal peta nasional. */
export const DEFAULT_MAP_ZOOM = 5;

/**
 * Mengembalikan langkah grid snapping (derajat) sesuai zoom untuk meningkatkan
 * cache-hit browser/CDN tanpa memotong titik di tepi viewport.
 */
function snapStepForZoom(zoom: number): number {
  if (zoom <= 6) return 1;
  if (zoom <= 9) return 0.5;
  if (zoom <= 11) return 0.1;
  if (zoom <= 13) return 0.02;
  return 0.005;
}

/**
 * Membulatkan bbox ke luar mengikuti grid sesuai zoom sehingga geser peta
 * beberapa piksel menghasilkan URL `GET /api/places` yang sama dan langsung
 * kena cache Edge CDN (`sin1`) / browser.
 */
export function snapBboxForZoom(bbox: string, zoom: number): string {
  const parts = bbox.split(",").map((p) => Number(p.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    return bbox;
  }

  const [rawMinLng, rawMinLat, rawMaxLng, rawMaxLat] = parts;
  const step = snapStepForZoom(zoom);
  const decimals = step >= 0.1 ? 2 : step >= 0.02 ? 3 : 4;

  const minLng = clamp(Math.floor(rawMinLng / step) * step, -180, 180);
  const minLat = clamp(Math.floor(rawMinLat / step) * step, -90, 90);
  const maxLng = clamp(Math.ceil(rawMaxLng / step) * step, -180, 180);
  const maxLat = clamp(Math.ceil(rawMaxLat / step) * step, -90, 90);

  return [minLng, minLat, maxLng, maxLat]
    .map((v) => {
      const normalized = v === 0 ? 0 : v;
      const str = normalized.toFixed(decimals);
      return str === `-0.${"0".repeat(decimals)}` ? (0).toFixed(decimals) : str;
    })
    .join(",");
}
