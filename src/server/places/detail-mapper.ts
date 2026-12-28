import {
  DEFAULT_PROFILE_API,
  PROFILES,
  PROFILE_API_TO_CODE,
  getScoreLabel,
  type CategoryCode,
  type ProfileApiCode,
  type ScoreLabelKey,
  type ScoreLabelToken,
} from "@/config/scoring";
import {
  ISSUE_CATEGORY_BY_CODE,
  ISSUE_SEVERITY_BY_CODE,
  applyIssuePenaltyToScore,
  calculateActiveIssuePenalty,
  type IssueCategoryApiCode,
  type IssueCategoryCode,
  type IssueSeverityApiCode,
  type IssueSeverityCode,
} from "@/config/issues";
import type { SessionUser } from "@/server/auth-guards";
import {
  calculatePlaceScores,
  type ScoringSubmissionInput,
} from "@/server/score/ScoreService";

export type CategoryScoreDto = {
  code: CategoryCode;
  name: string;
  score: number | null;
  answered_count: number;
  total_count: number;
  label_key: ScoreLabelKey;
  label: string;
  color: string;
};

export type PlaceDetailData = {
  place: {
    id: string;
    name: string;
    category: {
      slug: string;
      name: string;
    };
    address: string | null;
    lat: number;
    lng: number;
    source: "seed" | "osm" | "field";
    status: "pending" | "approved" | "rejected";
  };
  profile: ProfileApiCode;
  score: {
    total: number | null;
    base_total: number | null;
    issue_penalty: number;
    label_key: ScoreLabelKey;
    label: string;
    color: string;
    tint: string;
    icon: ScoreLabelToken["icon"];
    data_limited: boolean;
    contributor_count: number;
    completeness: number;
    last_updated: string | null;
  };
  all_scores: Array<{
    profile: ProfileApiCode;
    profile_name: string;
    total: number | null;
    base_total: number | null;
    label_key: ScoreLabelKey;
    label: string;
    color: string;
    tint: string;
    icon: ScoreLabelToken["icon"];
  }>;
  category_scores: CategoryScoreDto[];
  category_scores_by_profile: Record<ProfileApiCode, CategoryScoreDto[]>;
  item_consensus: Record<string, number>;
  problem_items: Array<{
    code: string;
    category_code: CategoryCode;
    label: string;
    consensus_value: number;
    severity: "no" | "partial";
  }>;
  active_issues: ActiveIssueDto[];
};

export type ActiveIssueDto = {
  id: string;
  category: IssueCategoryApiCode;
  category_label: string;
  severity: IssueSeverityApiCode;
  severity_label: string;
  title: string;
  description: string;
  is_temporary: boolean;
  duration_hours: number | null;
  expires_at: string | null;
  photo_url: string | null;
  created_at: string;
};

export type ApprovedIssueRecord = {
  id: string;
  category: IssueCategoryCode;
  severity: IssueSeverityCode;
  title: string;
  description: string;
  isTemporary?: boolean;
  durationHours?: number | null;
  expiresAt?: Date | string | null;
  hasPhoto?: boolean;
  createdAt: Date | string;
};

export type PlaceRecordForDetail = {
  id: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  source: "SEED" | "OSM" | "FIELD";
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdById: string | null;
  category: {
    slug: string;
    name: string;
  };
};

const VALID_PROFILE_APIS = new Set<string>([
  "wheelchair",
  "blind",
  "deaf",
  "elderly",
]);

export function normalizeProfileApi(raw?: string | null): ProfileApiCode {
  if (!raw) return DEFAULT_PROFILE_API;
  const cleaned = raw.trim().toLowerCase();
  if (VALID_PROFILE_APIS.has(cleaned)) {
    return cleaned as ProfileApiCode;
  }
  return DEFAULT_PROFILE_API;
}

/**
 * Kontrol visibilitas Place (docs/CONTRACT.md §1 & PROMPTS Hari 5 BE):
 * - Place APPROVED tampil publik.
 * - Place PENDING / REJECTED hanya dapat dilihat oleh pembuatnya atau ADMIN.
 */
export function canViewPlace(
  place: Pick<PlaceRecordForDetail, "status" | "createdById">,
  viewer: Pick<SessionUser, "id" | "role"> | null
): boolean {
  if (place.status === "APPROVED") {
    return true;
  }
  if (!viewer) {
    return false;
  }
  if (viewer.role === "ADMIN") {
    return true;
  }
  return place.createdById !== null && place.createdById === viewer.id;
}

/**
 * Membangun bentuk data detail fasilitas sesuai docs/CONTRACT.md §4.1.
 * Tidak menyertakan field sensitif (email, passwordHash, createdById, catatan privat).
 */
export type StoredPlaceScoreRecord = {
  profileCode: "WHEELCHAIR" | "BLIND" | "DEAF" | "ELDERLY";
  score: number | null;
  completeness: number;
  contributorCount: number;
  updatedAt: Date | string;
};

export function buildPlaceDetailData(
  place: PlaceRecordForDetail,
  approvedSubmissions: readonly ScoringSubmissionInput[],
  rawProfile?: string | null,
  approvedIssues: readonly ApprovedIssueRecord[] = [],
  now: Date = new Date(),
  storedScores: readonly StoredPlaceScoreRecord[] = []
): PlaceDetailData {
  const profileApi = normalizeProfileApi(rawProfile);
  const profileCode = PROFILE_API_TO_CODE[profileApi];
  const scored = calculatePlaceScores(approvedSubmissions);
  const useStoredFallback =
    approvedSubmissions.length === 0 &&
    storedScores.some((item) => item.score !== null);
  const storedByCode = new Map(storedScores.map((item) => [item.profileCode, item]));
  const activeStored = useStoredFallback ? storedByCode.get(profileCode) ?? null : null;
  const activeBaseRaw = useStoredFallback
    ? activeStored?.score ?? null
    : scored.profiles[profileCode].score;
  const activeCompleteness = useStoredFallback
    ? activeStored?.completeness ?? 0
    : scored.profiles[profileCode].completeness;
  const activeContributorCount = useStoredFallback
    ? activeStored?.contributorCount ?? 0
    : scored.profiles[profileCode].contributorCount;
  const activeDataLimited = useStoredFallback
    ? activeCompleteness < 0.4 || activeContributorCount < 2
    : scored.profiles[profileCode].dataLimited;
  const activeLastUpdated = useStoredFallback
    ? activeStored
      ? new Date(activeStored.updatedAt).toISOString()
      : null
    : scored.lastUpdated;

  // Saring hanya hambatan sementara yang belum kedaluwarsa
  const validActiveIssues = approvedIssues
    .filter((issue) => {
      if (!issue.expiresAt) return true;
      return new Date(issue.expiresAt).getTime() > now.getTime();
    })
    .sort((a, b) => {
      if (a.severity !== b.severity) {
        return a.severity === "CRITICAL" ? -1 : 1;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const issuePenalty = calculateActiveIssuePenalty(validActiveIssues);
  const adjustedActiveScore = applyIssuePenaltyToScore(
    activeBaseRaw,
    issuePenalty
  );
  const adjustedActiveLabel = getScoreLabel(adjustedActiveScore);

  const categoryScoresByProfile = {} as Record<ProfileApiCode, CategoryScoreDto[]>;
  for (const profile of PROFILES) {
    categoryScoresByProfile[profile.apiCode] = scored.profiles[
      profile.code
    ].categoryScores.map((cat) => ({
      code: cat.code,
      name: cat.name,
      score: cat.score,
      answered_count: cat.answeredCount,
      total_count: cat.totalCount,
      label_key: cat.label.label_key,
      label: cat.label.label,
      color: cat.label.color,
    }));
  }

  return {
    place: {
      id: place.id,
      name: place.name,
      category: {
        slug: place.category.slug,
        name: place.category.name,
      },
      address: place.address,
      lat: place.latitude,
      lng: place.longitude,
      source: place.source.toLowerCase() as "seed" | "osm" | "field",
      status: place.status.toLowerCase() as "pending" | "approved" | "rejected",
    },
    profile: profileApi,
    score: {
      total: adjustedActiveScore,
      base_total: activeBaseRaw,
      issue_penalty: issuePenalty,
      label_key: adjustedActiveLabel.label_key,
      label: adjustedActiveLabel.label,
      color: adjustedActiveLabel.color,
      tint: adjustedActiveLabel.tint,
      icon: adjustedActiveLabel.icon,
      data_limited: activeDataLimited,
      contributor_count: activeContributorCount,
      completeness: activeCompleteness,
      last_updated: activeLastUpdated,
    },
    all_scores: PROFILES.map((profile) => {
      const baseScore = useStoredFallback
        ? storedByCode.get(profile.code)?.score ?? null
        : scored.profiles[profile.code].score;
      const adjusted = applyIssuePenaltyToScore(baseScore, issuePenalty);
      const token = getScoreLabel(adjusted);
      return {
        profile: profile.apiCode,
        profile_name: profile.name,
        total: adjusted,
        base_total: baseScore,
        label_key: token.label_key,
        label: token.label,
        color: token.color,
        tint: token.tint,
        icon: token.icon,
      };
    }),
    category_scores: categoryScoresByProfile[profileApi],
    category_scores_by_profile: categoryScoresByProfile,
    item_consensus: scored.itemConsensus,
    problem_items: scored.problemItems.map((item) => ({
      code: item.code,
      category_code: item.categoryCode,
      label: item.label,
      consensus_value: item.consensusValue,
      severity: item.severity,
    })),
    active_issues: validActiveIssues.map((issue) => {
      const catMeta = ISSUE_CATEGORY_BY_CODE[issue.category];
      const sevMeta = ISSUE_SEVERITY_BY_CODE[issue.severity];
      return {
        id: issue.id,
        category: catMeta.apiCode,
        category_label: catMeta.label,
        severity: sevMeta.apiCode,
        severity_label: sevMeta.label,
        title: issue.title,
        description: issue.description,
        is_temporary: issue.isTemporary ?? true,
        duration_hours: issue.durationHours ?? null,
        expires_at: issue.expiresAt
          ? new Date(issue.expiresAt).toISOString()
          : null,
        photo_url: issue.hasPhoto ? `/api/issues/${issue.id}/photo` : null,
        created_at:
          issue.createdAt instanceof Date
            ? issue.createdAt.toISOString()
            : new Date(issue.createdAt).toISOString(),
      };
    }),
  };
}
