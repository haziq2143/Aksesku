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
