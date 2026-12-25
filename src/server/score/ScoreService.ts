import {
  ACTIVE_CRITERIA_COUNT,
  ANSWER_SCORES,
  CONTRIBUTOR_WEIGHTS,
  CRITERIA,
  CRITERION_CATEGORIES,
  PROFILES,
  SCORING_FLAGS,
  getCriterionMultiplier,
  getScoreLabel,
  isDataLimited,
  roundScore,
  type AnswerValue,
  type CategoryCode,
  type ProfileApiCode,
  type ProfileCode,
  type ScoreLabelToken,
} from "@/config/scoring";

/**
 * ScoreService — modul domain murni perhitungan skor AksesKu.
 * DILARANG mengimpor Prisma atau komponen UI di file ini.
 * Seluruh bobot, multiplier, dan ambang dibaca dari src/config/scoring.ts.
 */

export type ScoringSubmissionStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "SUPERSEDED";

export type ScoringAnswerInput = {
  criterionCode: string;
  value: AnswerValue;
};

export type ScoringSubmissionInput = {
  id: string;
  userId: string;
  status: ScoringSubmissionStatus;
  createdAt: Date | string;
  updatedAt?: Date | string;
  hasVerifiedPhoto?: boolean;
  userTrustLevel?: number;
  userRole?: "CONTRIBUTOR" | "ADMIN";
  answers: ScoringAnswerInput[];
};

export type CategoryScoreResult = {
  code: CategoryCode;
  name: string;
  score: number | null;
  answeredCount: number;
  totalCount: number;
  label: ScoreLabelToken;
};

export type ProfileScoreResult = {
  profileCode: ProfileCode;
  profileApi: ProfileApiCode;
  profileName: string;
  score: number | null;
  label: ScoreLabelToken;
  completeness: number; // 0..1
  contributorCount: number;
  dataLimited: boolean;
  categoryScores: CategoryScoreResult[];
};

export type ProblemItemResult = {
  code: string;
  categoryCode: CategoryCode;
  label: string;
  baseWeight: number;
  consensusValue: number; // 0..0.99
  severity: "no" | "partial"; // < 0.25 => "no", 0.25..0.99 => "partial"
};

export type PlaceScoringResult = {
  itemConsensus: Record<string, number>;
  answeredItemsCount: number;
  totalActiveItems: number;
  completeness: number; // 0..1
  contributorCount: number;
  dataLimited: boolean;
  lastUpdated: string | null; // ISO 8601 dari kontribusi APPROVED terakhir
  profiles: Record<ProfileCode, ProfileScoreResult>;
  problemItems: ProblemItemResult[];
};

export type ScoreCalculationOptions = {
  now?: Date;
  enableAdvancedContributorWeights?: boolean;
  enableAgeDecay?: boolean;
};

const ACTIVE_CRITERION_BY_CODE = new Map(
  CRITERIA.map((criterion) => [criterion.code, criterion])
);

const CRITERIA_BY_CATEGORY = new Map<CategoryCode, typeof CRITERIA[number][]>(
  CRITERION_CATEGORIES.map((category) => [
    category.code,
    CRITERIA.filter((c) => c.categoryCode === category.code),
  ])
);

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function isOlderThanMonths(
  date: Date,
  now: Date,
  months: number
): boolean {
  const threshold = new Date(now);
  threshold.setMonth(threshold.getMonth() - months);
  return date.getTime() < threshold.getTime();
}

/**
 * Menghitung bobot kontributor per submission berdasarkan flag di config.
 * Pada MVP P0 (kedua flag false), semua kontributor berbobot sama: 1.0.
 */
export function computeContributorWeight(
  submission: ScoringSubmissionInput,
  options: ScoreCalculationOptions = {}
): number {
  const useAdvanced =
    options.enableAdvancedContributorWeights ??
    SCORING_FLAGS.enableAdvancedContributorWeights;
  const useAgeDecay = options.enableAgeDecay ?? SCORING_FLAGS.enableAgeDecay;
  const now = options.now ?? new Date();

  let weight: number = CONTRIBUTOR_WEIGHTS.default;

  if (useAdvanced) {
    const isTrustedOrAdmin =
      submission.userRole === "ADMIN" ||
      (submission.userTrustLevel ?? 1) >= CONTRIBUTOR_WEIGHTS.minTrustLevel;

    if (isTrustedOrAdmin) {
      weight = CONTRIBUTOR_WEIGHTS.trustedOrAdmin;
    } else if (submission.hasVerifiedPhoto) {
      weight = CONTRIBUTOR_WEIGHTS.verifiedPhoto;
    }
  }

  if (useAgeDecay) {
    const referenceDate = toDate(submission.updatedAt ?? submission.createdAt);
    if (
      !Number.isNaN(referenceDate.getTime()) &&
      isOlderThanMonths(referenceDate, now, CONTRIBUTOR_WEIGHTS.ageDecayMonths)
    ) {
      weight *= CONTRIBUTOR_WEIGHTS.ageDecayFactor;
    }
  }

  return weight;
}

/**
 * Menghitung skor 4 profil, skor kategori A–F, dan daftar item bermasalah
 * dari peta konsensus item (`0..1`). Dipakai bersama oleh mesin skor backend
 * dan Simulator Dampak di halaman detail agar rumus 100% identik.
 */
export function calculateProfileScoresFromConsensus(
  itemConsensus: Readonly<Record<string, number>>,
  meta: {
    contributorCount?: number;
    lastUpdated?: string | null;
  } = {}
): Omit<PlaceScoringResult, "itemConsensus"> & {
  itemConsensus: Record<string, number>;
} {
  const normalizedConsensus: Record<string, number> = { ...itemConsensus };
  const answeredItemsCount = Object.keys(normalizedConsensus).length;
  const completeness =
    ACTIVE_CRITERIA_COUNT > 0
      ? Math.round((answeredItemsCount / ACTIVE_CRITERIA_COUNT) * 10000) / 10000
      : 0;
  const contributorCount = meta.contributorCount ?? 0;
  const dataLimited =
    answeredItemsCount === 0
      ? true
      : isDataLimited(completeness, contributorCount);

  const profiles = {} as Record<ProfileCode, ProfileScoreResult>;

  for (const profile of PROFILES) {
    let profileNumerator = 0;
    let profileDenominator = 0;

    const categoryScores: CategoryScoreResult[] = CRITERION_CATEGORIES.map(
      (category) => {
        const categoryItems = CRITERIA_BY_CATEGORY.get(category.code) ?? [];
        let catNumerator = 0;
        let catDenominator = 0;
        let catAnswered = 0;

        for (const item of categoryItems) {
          const consensus = normalizedConsensus[item.code];
          if (consensus === undefined) {
            continue;
          }

          const multiplier = getCriterionMultiplier(
            item.code,
            item.categoryCode,
            profile.code
          );
          const effectiveWeight = item.baseWeight * multiplier;

          catAnswered += 1;
          catNumerator += effectiveWeight * consensus;
          catDenominator += effectiveWeight;

          profileNumerator += effectiveWeight * consensus;
          profileDenominator += effectiveWeight;
        }

        const catScore =
          catDenominator > 0
            ? roundScore((catNumerator / catDenominator) * 100)
            : null;

        return {
          code: category.code,
          name: category.name,
          score: catScore,
          answeredCount: catAnswered,
          totalCount: categoryItems.length,
          label: getScoreLabel(catScore),
        };
      }
    );

    const profileScore =
      profileDenominator > 0
        ? roundScore((profileNumerator / profileDenominator) * 100)
        : null;

    profiles[profile.code] = {
      profileCode: profile.code,
      profileApi: profile.apiCode,
      profileName: profile.name,
      score: profileScore,
      label: getScoreLabel(profileScore),
      completeness,
      contributorCount,
      dataLimited,
      categoryScores,
    };
  }

  const problemItems: ProblemItemResult[] = [];
  for (const criterion of CRITERIA) {
    const consensus = normalizedConsensus[criterion.code];
    if (consensus === undefined || consensus >= 1) {
      continue;
    }

    const roundedConsensus = Math.round(consensus * 100) / 100;
    problemItems.push({
      code: criterion.code,
      categoryCode: criterion.categoryCode,
      label: criterion.label,
      baseWeight: criterion.baseWeight,
      consensusValue: roundedConsensus,
      severity: roundedConsensus < 0.25 ? "no" : "partial",
    });
  }

  problemItems.sort((a, b) => {
    if (a.consensusValue !== b.consensusValue) {
      return a.consensusValue - b.consensusValue;
    }
    if (a.baseWeight !== b.baseWeight) {
      return b.baseWeight - a.baseWeight;
    }
    return a.code.localeCompare(b.code);
  });

  return {
    itemConsensus: normalizedConsensus,
    answeredItemsCount,
    totalActiveItems: ACTIVE_CRITERIA_COUNT,
    completeness,
    contributorCount,
    dataLimited,
    lastUpdated: meta.lastUpdated ?? null,
    profiles,
    problemItems,
  };
}

/**
 * Menghitung konsensus per item, skor 4 profil, skor kategori A–F (beserta
 * kelengkapan per kategori), indikator kualitas data, dan daftar item bermasalah.
 */
export function calculatePlaceScores(
  submissions: readonly ScoringSubmissionInput[],
  options: ScoreCalculationOptions = {}
): PlaceScoringResult {
  const approvedSubmissions = submissions.filter(
    (sub) => sub.status === "APPROVED"
  );

  // Akumulator konsensus per item: nilai_item = Σ(nilai × bobot) / Σ(bobot)
  const itemAccumulator = new Map<
    string,
    { weightedSum: number; totalWeight: number }
  >();
  const validContributorIds = new Set<string>();
  let latestApprovedTime: number | null = null;

  for (const submission of approvedSubmissions) {
    const contributorWeight = computeContributorWeight(submission, options);
    let hasValidAnswerInSubmission = false;

    for (const answer of submission.answers) {
      if (!ACTIVE_CRITERION_BY_CODE.has(answer.criterionCode)) {
        continue;
      }

      const numericValue = ANSWER_SCORES[answer.value];
      if (numericValue === null || numericValue === undefined) {
        // UNKNOWN dikeluarkan dari pembilang dan penyebut
        continue;
      }

      hasValidAnswerInSubmission = true;
      const current = itemAccumulator.get(answer.criterionCode) ?? {
        weightedSum: 0,
        totalWeight: 0,
      };
      current.weightedSum += numericValue * contributorWeight;
      current.totalWeight += contributorWeight;
      itemAccumulator.set(answer.criterionCode, current);
    }

    if (hasValidAnswerInSubmission) {
      validContributorIds.add(submission.userId);
      const ts = toDate(submission.updatedAt ?? submission.createdAt).getTime();
      if (!Number.isNaN(ts)) {
        latestApprovedTime =
          latestApprovedTime === null ? ts : Math.max(latestApprovedTime, ts);
      }
    }
  }

  const itemConsensus: Record<string, number> = {};
  for (const [code, acc] of itemAccumulator.entries()) {
    if (acc.totalWeight > 0) {
      itemConsensus[code] = acc.weightedSum / acc.totalWeight;
    }
  }

  return calculateProfileScoresFromConsensus(itemConsensus, {
    contributorCount: validContributorIds.size,
    lastUpdated:
      latestApprovedTime === null
        ? null
        : new Date(latestApprovedTime).toISOString(),
  });
}
