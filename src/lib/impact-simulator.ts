import {
  CRITERIA,
  PROFILES,
  PROFILE_API_TO_CODE,
  getCriterionMultiplier,
  getScoreLabel,
  roundScore,
  type ProfileApiCode,
  type ScoreLabelToken,
} from "@/config/scoring";
import { applyIssuePenaltyToScore } from "@/config/issues";
import { calculateProfileScoresFromConsensus } from "@/server/score/ScoreService";

export type SimulatorCandidateItem = {
  code: string;
  categoryCode: string;
  categoryName: string;
  label: string;
  currentValue: number | null; // null = belum dinilai, < 1 = NO/PARTIAL
  currentStatusLabel: "Tidak tersedia" | "Sebagian" | "Belum dinilai";
  estimatedGainForActiveProfile: number; // perkiraan kenaikan poin bila item diperbaiki ke YES (1.0)
};

export type SimulatedProfileSummary = {
  profile: ProfileApiCode;
  profileName: string;
  currentScore: number | null;
  simulatedScore: number | null;
  delta: number | null;
  simulatedLabel: ScoreLabelToken;
};

export type ImpactSimulationResult = {
  candidates: SimulatorCandidateItem[];
  profiles: SimulatedProfileSummary[];
  activeSummary: SimulatedProfileSummary;
};

function computeSingleItemGain(
  baseConsensus: Readonly<Record<string, number>>,
  itemCode: string,
  activeProfile: ProfileApiCode,
  issuePenalty: number
): number {
  const profileCode = PROFILE_API_TO_CODE[activeProfile];
  const baseResult = calculateProfileScoresFromConsensus(baseConsensus);
  const nextResult = calculateProfileScoresFromConsensus({
    ...baseConsensus,
    [itemCode]: 1,
  });

  const before = applyIssuePenaltyToScore(
    baseResult.profiles[profileCode].score,
    issuePenalty
  );
  const after = applyIssuePenaltyToScore(
    nextResult.profiles[profileCode].score,
    issuePenalty
  );

  if (after === null) return 0;
  if (before === null) {
    // Lokasi belum punya data: pakai perkiraan porsi bobot relatif item
    const item = CRITERIA.find((c) => c.code === itemCode);
    if (!item) return 0;
    const m = getCriterionMultiplier(item.code, item.categoryCode, profileCode);
    return roundScore(item.baseWeight * m);
  }
  return Math.max(0, roundScore(after - before));
}

/**
 * Mensimulasikan dampak perbaikan fasilitas terhadap seluruh 4 profil
 * dan memberi daftar item prioritas berdasarkan potensi kenaikan skor.
 */
export function runAccessibilitySimulation(input: {
  itemConsensus: Readonly<Record<string, number>>;
  simulatedFixedCodes: readonly string[];
  activeProfile: ProfileApiCode;
  issuePenalty?: number;
}): ImpactSimulationResult {
  const issuePenalty = input.issuePenalty ?? 0;
  const fixedSet = new Set(input.simulatedFixedCodes);

  const nextConsensus: Record<string, number> = { ...input.itemConsensus };
  for (const code of fixedSet) {
    nextConsensus[code] = 1;
  }

  const baseScored = calculateProfileScoresFromConsensus(input.itemConsensus);
  const simScored = calculateProfileScoresFromConsensus(nextConsensus);

  const profiles: SimulatedProfileSummary[] = PROFILES.map((profile) => {
    const rawCurrent = baseScored.profiles[profile.code].score;
    const rawSimulated = simScored.profiles[profile.code].score;
    const currentScore =
      rawCurrent === null
        ? null
        : roundScore(applyIssuePenaltyToScore(rawCurrent, issuePenalty) ?? rawCurrent);
    const simulatedScore =
      rawSimulated === null
        ? null
        : roundScore(applyIssuePenaltyToScore(rawSimulated, issuePenalty) ?? rawSimulated);

    const delta =
      currentScore !== null && simulatedScore !== null
        ? roundScore(simulatedScore - currentScore)
        : simulatedScore !== null
          ? simulatedScore
          : null;

    return {
      profile: profile.apiCode,
      profileName: profile.name,
      currentScore,
      simulatedScore,
      delta,
      simulatedLabel: getScoreLabel(simulatedScore),
    };
  });

  const activeSummary =
    profiles.find((p) => p.profile === input.activeProfile) ?? profiles[0];

  const candidates: SimulatorCandidateItem[] = [];
  for (const item of CRITERIA) {
    const val = input.itemConsensus[item.code];
    if (val !== undefined && val >= 1) {
      continue;
    }

    const statusLabel: SimulatorCandidateItem["currentStatusLabel"] =
      val === undefined
        ? "Belum dinilai"
        : val < 0.25
          ? "Tidak tersedia"
          : "Sebagian";

    const gain = computeSingleItemGain(
      input.itemConsensus,
      item.code,
      input.activeProfile,
      issuePenalty
    );

    candidates.push({
      code: item.code,
      categoryCode: item.categoryCode,
      categoryName: item.categoryName,
      label: item.label,
      currentValue: val === undefined ? null : Math.round(val * 100) / 100,
      currentStatusLabel: statusLabel,
      estimatedGainForActiveProfile: gain,
    });
  }

  candidates.sort((a, b) => {
    // Prioritaskan item yang memang bermasalah (NO/PARTIAL) dibanding yg belum dinilai,
    // lalu urut berdasarkan estimasi kenaikan skor terbesar
    const aEvaluated = a.currentValue !== null ? 1 : 0;
    const bEvaluated = b.currentValue !== null ? 1 : 0;
    if (bEvaluated !== aEvaluated) return bEvaluated - aEvaluated;
    if (b.estimatedGainForActiveProfile !== a.estimatedGainForActiveProfile) {
      return b.estimatedGainForActiveProfile - a.estimatedGainForActiveProfile;
    }
    return a.code.localeCompare(b.code);
  });

  return {
    candidates,
    profiles,
    activeSummary,
  };
}
