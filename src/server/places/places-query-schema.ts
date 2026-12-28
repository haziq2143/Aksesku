import { z } from "zod";
import {
  DEFAULT_PROFILE_API,
  PROFILE_API_TO_CODE,
  getScoreLabel,
  isDataLimited,
  roundScore,
  type ProfileApiCode,
  type ProfileCode,
  type ScoreLabelKey,
  type ScoreLabelToken,
} from "@/config/scoring";
import {
  applyIssuePenaltyToScore,
  calculateActiveIssuePenalty,
  type IssueSeverityCode,
} from "@/config/issues";

export type BoundingBox = {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
};

export type ParsedPlacesQuery = {
  profile: ProfileApiCode;
  profileCode: ProfileCode;
  q?: string;
  category?: string;
  province?: string;
  minScore?: number;
  bbox?: BoundingBox;
  zoom?: number;
  limit: number;
  page: number;
  pageSize: number;
};

export type PlaceMarker = {
  id: string;
  name: string;
  category: {
    slug: string;
    name: string;
  };
  lat: number;
  lng: number;
  score: number | null;
  label_key: ScoreLabelKey;
  label: string;
  color: string;
  icon: ScoreLabelToken["icon"];
  data_limited: boolean;
  contributor_count: number;
};

export type MapCluster = {
  kind: "cluster";
  id: string;
  lat: number;
  lng: number;
  count: number;
};

/** Zona peta yang masih memakai cluster grid server-side. */
export const CLUSTER_MAX_ZOOM = 11;

/** Ukuran sel grid cluster (derajat) untuk level zoom Leaflet. */
export function clusterStepForZoom(zoom: number): number {
  return 360 / 2 ** (zoom + 1);
}

export type MapItem = PlaceMarker | MapCluster;

export function isMapCluster(item: MapItem): item is MapCluster {
  return "kind" in item && item.kind === "cluster";
}

export type PlaceWithOptionalScore = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  category: {
    slug: string;
    name: string;
  };
  scoreRecord?: {
    score: number | null;
    completeness: number;
    contributorCount: number;
  } | null;
  activeIssues?: ReadonlyArray<{ severity: IssueSeverityCode }>;
};

const VALID_PROFILES = ["wheelchair", "blind", "deaf", "elderly"] as const;

function parseBboxString(raw: string): BoundingBox | null {
  const parts = raw.split(",").map((part) => part.trim());
  if (parts.length !== 4 || parts.some((p) => p === "")) {
    return null;
  }

  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isFinite(n))) {
    return null;
  }

  const [minLng, minLat, maxLng, maxLat] = nums;
  if (minLng < -180 || maxLng > 180 || minLng > maxLng) {
    return null;
  }
  if (minLat < -90 || maxLat > 90 || minLat > maxLat) {
    return null;
  }

  return { minLng, minLat, maxLng, maxLat };
}

const rawPlacesQuerySchema = z.object({
  profile: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .transform((val) => (val === undefined || val === "" ? DEFAULT_PROFILE_API : val))
    .refine(
      (val): val is ProfileApiCode =>
        (VALID_PROFILES as readonly string[]).includes(val),
      {
        message:
          "Profil harus salah satu dari: wheelchair, blind, deaf, elderly.",
      }
    ),
  q: z
    .string()
    .trim()
    .max(100, "Kata kunci pencarian maksimal 100 karakter.")
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  category: z
    .string()
    .trim()
    .max(100, "Slug kategori maksimal 100 karakter.")
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  province: z
    .string()
    .trim()
    .toLowerCase()
    .max(80, "Slug provinsi maksimal 80 karakter.")
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  min_score: z
    .string()
    .trim()
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === "") {
        return undefined;
      }
      const num = Number(val);
      if (!Number.isFinite(num) || num < 0 || num > 100) {
        ctx.addIssue({
          code: "custom",
          message: "min_score harus berupa angka antara 0 sampai 100.",
        });
        return z.NEVER;
      }
      return num;
    }),
  bbox: z
    .string()
    .trim()
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === "") {
        return undefined;
      }
      const parsed = parseBboxString(val);
      if (!parsed) {
        ctx.addIssue({
          code: "custom",
          message:
            "Format bbox harus minLng,minLat,maxLng,maxLat dengan rentang koordinat valid.",
        });
        return z.NEVER;
      }
      return parsed;
    }),
  limit: z
    .string()
    .trim()
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === "") {
        return 100;
      }
      const num = Number(val);
      if (!Number.isInteger(num) || num < 1 || num > 500) {
        ctx.addIssue({
          code: "custom",
          message: "limit harus bilangan bulat antara 1 sampai 500.",
        });
        return z.NEVER;
      }
      return num;
    }),
  zoom: z
    .string()
    .trim()
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === "") {
        return undefined;
      }
      const num = Number(val);
      if (!Number.isInteger(num) || num < 0 || num > 19) {
        ctx.addIssue({
          code: "custom",
          message: "zoom harus bilangan bulat antara 0 sampai 19.",
        });
        return z.NEVER;
      }
      return num;
    }),
  page: z
    .string()
    .trim()
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === "") {
        return 1;
      }
      const num = Number(val);
      if (!Number.isInteger(num) || num < 1 || num > 100000) {
        ctx.addIssue({
          code: "custom",
          message: "page harus bilangan bulat antara 1 sampai 100000.",
        });
        return z.NEVER;
      }
      return num;
    }),
  pageSize: z
    .string()
    .trim()
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === "") {
        return 20;
      }
      const num = Number(val);
      if (!Number.isInteger(num) || num < 1 || num > 100) {
        ctx.addIssue({
          code: "custom",
          message: "pageSize harus bilangan bulat antara 1 sampai 100.",
        });
        return z.NEVER;
      }
      return num;
    }),
});

export type ParsePlacesQueryResult =
  | { ok: true; data: ParsedPlacesQuery }
  | { ok: false; fieldErrors: Record<string, string[]> };

export function parsePlacesQuery(
  searchParams: URLSearchParams | Record<string, string | undefined>
): ParsePlacesQueryResult {
  const rawInput =
    searchParams instanceof URLSearchParams
      ? {
          profile: searchParams.get("profile") ?? undefined,
          q: searchParams.get("q") ?? undefined,
          category: searchParams.get("category") ?? undefined,
          province: searchParams.get("province") ?? undefined,
          min_score: searchParams.get("min_score") ?? undefined,
          bbox: searchParams.get("bbox") ?? undefined,
          limit: searchParams.get("limit") ?? undefined,
          zoom: searchParams.get("zoom") ?? undefined,
          page: searchParams.get("page") ?? undefined,
          pageSize: searchParams.get("pageSize") ?? undefined,
        }
      : searchParams;

  const result = rawPlacesQuerySchema.safeParse(rawInput);
  if (!result.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of result.error.issues) {
      const key = String(issue.path[0] ?? "query");
      fieldErrors[key] = fieldErrors[key] ?? [];
      fieldErrors[key].push(issue.message);
    }
    return { ok: false, fieldErrors };
  }

  return {
    ok: true,
    data: {
      profile: result.data.profile,
      profileCode: PROFILE_API_TO_CODE[result.data.profile],
      q: result.data.q,
      category: result.data.category,
      province: result.data.province,
      minScore: result.data.min_score,
      bbox: result.data.bbox,
      zoom: result.data.zoom,
      limit: result.data.limit,
      page: result.data.page,
      pageSize: result.data.pageSize,
    },
  };
}

/**
 * Mengubah baris Place + PlaceScore menjadi bentuk marker FR-11 persis
 * sesuai docs/CONTRACT.md §3.1. Tidak pernah mengarang skor bila PlaceScore kosong.
 */
export function toPlaceMarker(input: PlaceWithOptionalScore): PlaceMarker {
  const scoreRecord = input.scoreRecord ?? null;
  const rawScore = scoreRecord?.score ?? null;
  const penalty = calculateActiveIssuePenalty(input.activeIssues ?? []);
  const adjustedScore = applyIssuePenaltyToScore(rawScore, penalty);
  const score = adjustedScore === null ? null : roundScore(adjustedScore);
  const labelToken = getScoreLabel(score);

  const contributorCount = scoreRecord?.contributorCount ?? 0;
  const dataLimited =
    score === null || scoreRecord === null
      ? true
      : isDataLimited(scoreRecord.completeness, contributorCount);

  return {
    id: input.id,
    name: input.name,
    category: {
      slug: input.category.slug,
      name: input.category.name,
    },
    lat: input.latitude,
    lng: input.longitude,
    score,
    label_key: labelToken.label_key,
    label: labelToken.label,
    color: labelToken.color,
    icon: labelToken.icon,
    data_limited: dataLimited,
    contributor_count: contributorCount,
  };
}
