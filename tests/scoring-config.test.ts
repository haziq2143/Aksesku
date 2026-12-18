import { describe, expect, it } from "vitest";
import {
  ACTIVE_CRITERIA_COUNT,
  ANSWER_SCORES,
  CRITERIA,
  PROFILES,
  SCORING_FLAGS,
  TOTAL_BASE_WEIGHT,
  getCriterionMultiplier,
  getScoreLabel,
  isDataLimited,
} from "@/config/scoring";

describe("src/config/scoring.ts constants (PRD §8-9 & CONTRACT §2.2/§6)", () => {
  it("defines 17 criteria A1-F2 whose base weights sum to exactly 100", () => {
    expect(CRITERIA).toHaveLength(17);
    expect(ACTIVE_CRITERIA_COUNT).toBe(17);

    const sum = CRITERIA.reduce((acc, item) => acc + item.baseWeight, 0);
    expect(sum).toBe(TOTAL_BASE_WEIGHT);
    expect(sum).toBe(100);

    const uniqueCodes = new Set(CRITERIA.map((c) => c.code));
    expect(uniqueCodes.size).toBe(17);
  });

  it("defines 4 MVP profiles and answer score mappings", () => {
    expect(PROFILES.map((p) => p.code)).toEqual([
      "WHEELCHAIR",
      "BLIND",
      "DEAF",
      "ELDERLY",
    ]);
    expect(ANSWER_SCORES).toEqual({
      YES: 1,
      PARTIAL: 0.5,
      NO: 0,
      UNKNOWN: null,
    });
    expect(SCORING_FLAGS.enableAdvancedContributorWeights).toBe(false);
    expect(SCORING_FLAGS.enableAgeDecay).toBe(false);
  });

  it("applies category multipliers and special item overrides (B2, D1, D3)", () => {
    // Normal category multiplier
    expect(getCriterionMultiplier("A1", "A", "WHEELCHAIR")).toBe(1.5);
    expect(getCriterionMultiplier("C1", "C", "BLIND")).toBe(0.7);
    expect(getCriterionMultiplier("F1", "F", "DEAF")).toBe(1.5);

    // B2 override: BLIND=2.0, others=0.3 (replaces category B multiplier)
    expect(getCriterionMultiplier("B2", "B", "BLIND")).toBe(2.0);
    expect(getCriterionMultiplier("B2", "B", "WHEELCHAIR")).toBe(0.3);
    expect(getCriterionMultiplier("B2", "B", "DEAF")).toBe(0.3);
    expect(getCriterionMultiplier("B2", "B", "ELDERLY")).toBe(0.3);

    // D1 override: BLIND=2.0, others=0.3
    expect(getCriterionMultiplier("D1", "D", "BLIND")).toBe(2.0);
    expect(getCriterionMultiplier("D1", "D", "WHEELCHAIR")).toBe(0.3);
    expect(getCriterionMultiplier("D1", "D", "DEAF")).toBe(0.3);
    expect(getCriterionMultiplier("D1", "D", "ELDERLY")).toBe(0.3);

    // D3 override: DEAF=2.0, others=0.3
    expect(getCriterionMultiplier("D3", "D", "DEAF")).toBe(2.0);
    expect(getCriterionMultiplier("D3", "D", "WHEELCHAIR")).toBe(0.3);
    expect(getCriterionMultiplier("D3", "D", "BLIND")).toBe(0.3);
    expect(getCriterionMultiplier("D3", "D", "ELDERLY")).toBe(0.3);
  });

  it("maps score boundaries (including rounding edges 79.4 vs 79.6) to WCAG AA tokens without contradiction", () => {
    expect(getScoreLabel(null)).toMatchObject({
      label_key: "unavailable",
      label: "Data belum tersedia",
      color: "#455A64",
      icon: "circle-help",
    });
    expect(getScoreLabel(0).label_key).toBe("hard_to_access");
    expect(getScoreLabel(39.4).label_key).toBe("hard_to_access");
    expect(getScoreLabel(39.6).label_key).toBe("limited");
    expect(getScoreLabel(40)).toMatchObject({
      label_key: "limited",
      color: "#B33A08",
      icon: "diamond-minus",
    });
    expect(getScoreLabel(59.4).label_key).toBe("limited");
    expect(getScoreLabel(59.6).label_key).toBe("fairly_accessible");
    expect(getScoreLabel(60)).toMatchObject({
      label_key: "fairly_accessible",
      color: "#6E6200",
      icon: "triangle-alert",
    });
    expect(getScoreLabel(79.4).label_key).toBe("fairly_accessible");
    expect(getScoreLabel(79.6).label_key).toBe("very_accessible");
    expect(getScoreLabel(80)).toMatchObject({
      label_key: "very_accessible",
      color: "#0B7A62",
      icon: "circle-check",
    });
    expect(getScoreLabel(100).label_key).toBe("very_accessible");
  });

  it("flags dataLimited when completeness < 0.40 or contributors < 2", () => {
    expect(isDataLimited(0.39, 5)).toBe(true);
    expect(isDataLimited(0.8, 1)).toBe(true);
    expect(isDataLimited(0.4, 2)).toBe(false);
    expect(isDataLimited(1.0, 3)).toBe(false);
  });
});
