import { describe, expect, it } from "vitest";
import { CRITERIA, getScoreLabel } from "@/config/scoring";
import {
  calculatePlaceScores,
  type ScoringSubmissionInput,
} from "@/server/score/ScoreService";

function makeSubmission(
  overrides: Partial<ScoringSubmissionInput> & {
    id: string;
    userId: string;
    answers: ScoringSubmissionInput["answers"];
  }
): ScoringSubmissionInput {
  return {
    status: "APPROVED",
    createdAt: "2026-12-16T10:00:00.000Z",
    updatedAt: "2026-12-16T10:00:00.000Z",
    userRole: "CONTRIBUTOR",
    userTrustLevel: 1,
    ...overrides,
  };
}

describe("ScoreService (PRD §8-9 & docs/CONTRACT.md §6-7)", () => {
  it("matches the hand-worked contract reference calculation for WHEELCHAIR", () => {
    /**
     * Hitungan tangan acuan docs/CONTRACT.md §7 (Profil WHEELCHAIR):
     * - A1 = YES (bobot 10, mult A = 1.5)     -> 10 * 1.5 * 1   = 15.0  | penyebut = 15.0
     * - A2 = PARTIAL (bobot 6, mult A = 1.5)  ->  6 * 1.5 * 0.5 =  4.5  | penyebut =  9.0
     * - C1 = NO (bobot 12, mult C = 1.5)      -> 12 * 1.5 * 0   =  0.0  | penyebut = 18.0
     * - D1 = UNKNOWN                          -> diabaikan
     *
     * Total WHEELCHAIR = Math.round((19.5 / 42) * 100) = Math.round(46.4285...) = 46 ("limited")
     * Kategori A       = Math.round((19.5 / 24) * 100) = Math.round(81.25) = 81 (2/4 item terjawab)
     * Kategori C       = (0 / 18) * 100                = 0                  (1/3 item terjawab)
     * Kategori D       = null                                               (0/3 item terjawab)
     * Completeness     = 3 / 17                        = 0.1765 (< 0.40) -> dataLimited = true
     */
    const result = calculatePlaceScores([
      makeSubmission({
        id: "sub_1",
        userId: "user_1",
        answers: [
          { criterionCode: "A1", value: "YES" },
          { criterionCode: "A2", value: "PARTIAL" },
          { criterionCode: "C1", value: "NO" },
          { criterionCode: "D1", value: "UNKNOWN" },
        ],
      }),
    ]);

    const wheelchair = result.profiles.WHEELCHAIR;
    expect(wheelchair.score).toBe(46);
    expect(wheelchair.label.label_key).toBe("limited");
    expect(wheelchair.completeness).toBe(0.1765);
    expect(wheelchair.contributorCount).toBe(1);
    expect(wheelchair.dataLimited).toBe(true);

    const catA = wheelchair.categoryScores.find((c) => c.code === "A");
    const catC = wheelchair.categoryScores.find((c) => c.code === "C");
    const catD = wheelchair.categoryScores.find((c) => c.code === "D");

    expect(catA).toMatchObject({
      score: 81,
      answeredCount: 2,
      totalCount: 4,
    });
    expect(catC).toMatchObject({
      score: 0,
      answeredCount: 1,
      totalCount: 3,
    });
    expect(catD).toMatchObject({
      score: null,
      answeredCount: 0,
      totalCount: 3,
    });

    // Item bermasalah: C1 (0, "no") lalu A2 (0.5, "partial")
    expect(result.problemItems.map((p) => [p.code, p.consensusValue, p.severity])).toEqual([
      ["C1", 0, "no"],
      ["A2", 0.5, "partial"],
    ]);
  });

  it("computes multi-contributor item consensus and applies D1/D3 special overrides accurately", () => {
    /**
     * Hitungan tangan 2 kontributor (bobot default 1.0 semua):
     * - A1 (bobot 10): User 1 YES (1) + User 2 PARTIAL (0.5) => konsensus = 0.75
     * - D1 (bobot 8):  User 1 NO (0)  + User 2 NO (0)        => konsensus = 0.00
     * - D3 (bobot 6):  User 1 YES (1) + User 2 NO (0)        => konsensus = 0.50
     *
     * WHEELCHAIR (A=1.5, D1 override=0.3, D3 override=0.3):
     *   pembilang = 10*1.5*0.75 + 8*0.3*0 + 6*0.3*0.5 = 11.25 + 0 + 0.9 = 12.15
     *   penyebut  = 15 + 2.4 + 1.8 = 19.2
     *   skor      = 12.15 / 19.2 * 100 = 63.28125 -> 63.28 ("fairly_accessible")
     *
     * BLIND (A=1.0, D1 override=2.0, D3 override=0.3):
     *   pembilang = 10*1.0*0.75 + 8*2.0*0 + 6*0.3*0.5 = 7.5 + 0 + 0.9 = 8.4
     *   penyebut  = 10 + 16 + 1.8 = 27.8
     *   skor      = 8.4 / 27.8 * 100 = 30.2158... -> 30.22 ("hard_to_access")
     *
     * DEAF (A=0.5, D1 override=0.3, D3 override=2.0):
     *   pembilang = 10*0.5*0.75 + 8*0.3*0 + 6*2.0*0.5 = 3.75 + 0 + 6.0 = 9.75
     *   penyebut  = 5 + 2.4 + 12 = 19.4
     *   skor      = 9.75 / 19.4 * 100 = 50.2577... -> 50.26 ("limited")
     */
    const result = calculatePlaceScores([
      makeSubmission({
        id: "sub_a",
        userId: "user_1",
        updatedAt: "2026-12-15T08:00:00.000Z",
        answers: [
          { criterionCode: "A1", value: "YES" },
          { criterionCode: "D1", value: "NO" },
          { criterionCode: "D3", value: "YES" },
        ],
      }),
      makeSubmission({
        id: "sub_b",
        userId: "user_2",
        updatedAt: "2026-12-17T14:30:00.000Z",
        answers: [
          { criterionCode: "A1", value: "PARTIAL" },
          { criterionCode: "D1", value: "NO" },
          { criterionCode: "D3", value: "NO" },
        ],
      }),
    ]);

    expect(result.contributorCount).toBe(2);
    expect(result.lastUpdated).toBe("2026-12-17T14:30:00.000Z");
    expect(result.itemConsensus).toEqual({
      A1: 0.75,
      D1: 0,
      D3: 0.5,
    });
    expect(result.profiles.WHEELCHAIR.score).toBe(63);
    expect(result.profiles.WHEELCHAIR.label.label_key).toBe("fairly_accessible");
    expect(result.profiles.BLIND.score).toBe(30);
    expect(result.profiles.BLIND.label.label_key).toBe("hard_to_access");
    expect(result.profiles.DEAF.score).toBe(50);
    expect(result.profiles.DEAF.label.label_key).toBe("limited");
  });

  it("applies B2 override (BLIND=2.0, others=0.3 replacing category B multiplier)", () => {
    /**
     * B1 = YES (bobot 10), B2 = NO (bobot 4):
     * - WHEELCHAIR: B1 = 10*1.5 = 15, B2 = 4*0.3 = 1.2 -> Math.round(15 / 16.2 * 100) = 93
     * - BLIND:      B1 = 10*1.0 = 10, B2 = 4*2.0 = 8.0 -> Math.round(10 / 18.0 * 100) = 56
     */
    const result = calculatePlaceScores([
      makeSubmission({
        id: "sub_b2",
        userId: "user_1",
        answers: [
          { criterionCode: "B1", value: "YES" },
          { criterionCode: "B2", value: "NO" },
        ],
      }),
    ]);

    expect(result.profiles.WHEELCHAIR.score).toBe(93);
    expect(result.profiles.BLIND.score).toBe(56);
  });

  it("returns null scores and dataLimited=true when there are no submissions", () => {
    const result = calculatePlaceScores([]);

    expect(result.answeredItemsCount).toBe(0);
    expect(result.completeness).toBe(0);
    expect(result.contributorCount).toBe(0);
    expect(result.dataLimited).toBe(true);
    expect(result.lastUpdated).toBeNull();
    expect(result.problemItems).toEqual([]);

    for (const profileScore of Object.values(result.profiles)) {
      expect(profileScore.score).toBeNull();
      expect(profileScore.label.label_key).toBe("unavailable");
      expect(profileScore.dataLimited).toBe(true);
    }
  });

  it("returns null scores when every answer is UNKNOWN", () => {
    const result = calculatePlaceScores([
      makeSubmission({
        id: "sub_unknown",
        userId: "user_1",
        answers: [
          { criterionCode: "A1", value: "UNKNOWN" },
          { criterionCode: "C1", value: "UNKNOWN" },
        ],
      }),
    ]);

    expect(result.answeredItemsCount).toBe(0);
    expect(result.contributorCount).toBe(0);
    expect(result.profiles.WHEELCHAIR.score).toBeNull();
    expect(result.dataLimited).toBe(true);
  });

  it("ignores PENDING, REJECTED, and SUPERSEDED submissions completely", () => {
    const result = calculatePlaceScores([
      makeSubmission({
        id: "sub_pending",
        userId: "user_1",
        status: "PENDING",
        answers: [{ criterionCode: "A1", value: "NO" }],
      }),
      makeSubmission({
        id: "sub_rejected",
        userId: "user_2",
        status: "REJECTED",
        answers: [{ criterionCode: "A1", value: "NO" }],
      }),
      makeSubmission({
        id: "sub_superseded",
        userId: "user_3",
        status: "SUPERSEDED",
        answers: [{ criterionCode: "A1", value: "NO" }],
      }),
      makeSubmission({
        id: "sub_approved",
        userId: "user_4",
        status: "APPROVED",
        answers: [{ criterionCode: "A1", value: "YES" }],
      }),
    ]);

    expect(result.contributorCount).toBe(1);
    expect(result.profiles.WHEELCHAIR.score).toBe(100);
    expect(result.problemItems).toEqual([]);
  });

  it("sets dataLimited=true for single contributor even at 100% completeness, and false when >=40% & >=2 contributors", () => {
    const allYesAnswers = CRITERIA.map((c) => ({
      criterionCode: c.code,
      value: "YES" as const,
    }));

    // 1 kontributor, 17/17 terisi -> tetap dataLimited karena kontributor < 2
    const singleContributor = calculatePlaceScores([
      makeSubmission({
        id: "sub_single",
        userId: "user_1",
        answers: allYesAnswers,
      }),
    ]);
    expect(singleContributor.completeness).toBe(1);
    expect(singleContributor.contributorCount).toBe(1);
    expect(singleContributor.dataLimited).toBe(true);

    // 2 kontributor, 7/17 item terjawab (41.18% >= 40%) -> dataLimited = false
    const sevenItems = CRITERIA.slice(0, 7).map((c) => ({
      criterionCode: c.code,
      value: "YES" as const,
    }));
    const enoughData = calculatePlaceScores([
      makeSubmission({ id: "sub_c1", userId: "user_1", answers: sevenItems }),
      makeSubmission({ id: "sub_c2", userId: "user_2", answers: sevenItems }),
    ]);
    expect(enoughData.completeness).toBeGreaterThanOrEqual(0.4);
    expect(enoughData.contributorCount).toBe(2);
    expect(enoughData.dataLimited).toBe(false);
  });

  it("maps exact label boundaries at 39, 40, 59, 60, 79, 80", () => {
    expect(getScoreLabel(39).label_key).toBe("hard_to_access");
    expect(getScoreLabel(40).label_key).toBe("limited");
    expect(getScoreLabel(59).label_key).toBe("limited");
    expect(getScoreLabel(60).label_key).toBe("fairly_accessible");
    expect(getScoreLabel(79).label_key).toBe("fairly_accessible");
    expect(getScoreLabel(80).label_key).toBe("very_accessible");
  });

  it("is deterministic and idempotent regardless of answer/submission order", () => {
    const sub1 = makeSubmission({
      id: "s1",
      userId: "u1",
      answers: [
        { criterionCode: "A1", value: "YES" },
        { criterionCode: "C1", value: "PARTIAL" },
      ],
    });
    const sub2 = makeSubmission({
      id: "s2",
      userId: "u2",
      answers: [
        { criterionCode: "C1", value: "NO" },
        { criterionCode: "A1", value: "PARTIAL" },
      ],
    });

    const runA = calculatePlaceScores([sub1, sub2]);
    const runB = calculatePlaceScores([sub2, sub1]);

    expect(runA).toEqual(runB);
  });
});
