import { describe, expect, it } from "vitest";
import { runAccessibilitySimulation } from "@/lib/impact-simulator";
import { calculatePlaceScores } from "@/server/score/ScoreService";

describe("Impact Simulator (Accessibility Report Card)", () => {
  it("meningkatkan skor kursi roda secara deterministik sesuai rumus ScoreService saat A1 & C1 diperbaiki", () => {
    const baseScored = calculatePlaceScores([
      {
        id: "sub_1",
        userId: "u1",
        status: "APPROVED",
        createdAt: "2026-12-20T10:00:00Z",
        answers: [
          { criterionCode: "A1", value: "NO" },
          { criterionCode: "A2", value: "YES" },
          { criterionCode: "C1", value: "NO" },
          { criterionCode: "D1", value: "PARTIAL" },
        ],
      },
    ]);

    const sim = runAccessibilitySimulation({
      itemConsensus: baseScored.itemConsensus,
      simulatedFixedCodes: ["A1", "C1"],
      activeProfile: "wheelchair",
      issuePenalty: 0,
    });

    expect(sim.activeSummary.currentScore).toBe(
      baseScored.profiles.WHEELCHAIR.score
    );
    expect(sim.activeSummary.simulatedScore).toBeGreaterThan(90);
    expect(sim.activeSummary.delta).toBeGreaterThan(70);
    expect(sim.candidates[0]?.code).toBe("C1");
  });

  it("tetap memperhitungkan penalti hambatan sementara aktif pada simulasi", () => {
    const sim = runAccessibilitySimulation({
      itemConsensus: { A1: 0, C1: 1 },
      simulatedFixedCodes: ["A1"],
      activeProfile: "wheelchair",
      issuePenalty: 15,
    });

    expect(sim.activeSummary.currentScore).toBeCloseTo(39.55, 1); // 54.55 - 15
    expect(sim.activeSummary.simulatedScore).toBe(85); // 100 - 15
  });
});
