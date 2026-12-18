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
  minScore?: number;
  bbox?: BoundingBox;
  limit: number;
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
      if (!Number.isInteger(num) || num < 1 || num > 200) {
        ctx.addIssue({
          code: "custom",
          message: "limit harus bilangan bulat antara 1 sampai 200.",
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
          min_score: searchParams.get("min_score") ?? undefined,
          bbox: searchParams.get("bbox") ?? undefined,
          limit: searchParams.get("limit") ?? undefined,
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
      minScore: result.data.min_score,
      bbox: result.data.bbox,
      limit: result.data.limit,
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
  const score = rawScore === null ? null : roundScore(rawScore);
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
