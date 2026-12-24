import { describe, expect, it } from "vitest";
import { IssueStatus } from "@prisma/client";
import {
  applyIssuePenaltyToScore,
  calculateActiveIssuePenalty,
} from "@/config/issues";
import type { SessionUser } from "@/server/auth-guards";
import {
  approveIssueReportService,
  createIssueReportService,
  rejectIssueReportService,
  resolveIssueReportService,
  type IssueReportRepo,
} from "@/server/issues/service";

const CONTRIBUTOR: SessionUser = {
  id: "user_contrib_1",
  name: "Rina",
  email: "rina@example.com",
  role: "CONTRIBUTOR",
};

const ADMIN: SessionUser = {
  id: "user_admin_1",
  name: "Admin",
  email: "admin@example.com",
  role: "ADMIN",
};

function makeFakeIssueRepo(
  initialStatus: IssueStatus = IssueStatus.PENDING,
  recentCount = 0
) {
  let currentStatus = initialStatus;
  let lastCreated: Record<string, unknown> | null = null;
  let lastUpdated: Record<string, unknown> | null = null;

  const repo: IssueReportRepo = {
    findApprovedPlace: async (placeId) =>
      placeId === "place_ok" ? { id: "place_ok" } : null,
    countRecentIssuesByUser: async () => recentCount,
    createIssueReport: async (params) => {
      lastCreated = params;
      return { id: "issue_new_1" };
    },
    findIssueById: async (issueId) =>
      issueId === "issue_1"
        ? {
            id: "issue_1",
            placeId: "place_ok",
            status: currentStatus,
            isTemporary: true,
            durationHours: 48,
          }
        : null,
    updateIssueStatus: async (params) => {
      currentStatus = params.status;
      lastUpdated = params;
    },
  };

  return {
    repo,
    getLastCreated: () => lastCreated,
    getLastUpdated: () => lastUpdated,
    getStatus: () => currentStatus,
  };
}

describe("IssueReport & Temporary Alert service", () => {
  it("menolak laporan jika belum login", async () => {
    const { repo } = makeFakeIssueRepo();
    const res = await createIssueReportService(
      null,
      {
        placeId: "place_ok",
        category: "guiding_block",
        severity: "critical",
        title: "Guiding block mengarah ke parit",
        description:
          "Di sisi utara stasiun jalur pemandu belok ke selokan tanpa penutup.",
      },
      repo
    );

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("UNAUTHORIZED");
  });

  it("memvalidasi durasi sementara 24-72 jam & membuat status PENDING", async () => {
    const { repo, getLastCreated } = makeFakeIssueRepo();
    const res = await createIssueReportService(
      CONTRIBUTOR,
      {
        placeId: "place_ok",
        category: "elevator_or_lift",
        severity: "critical",
        isTemporary: true,
        durationHours: 72,
        title: "Lift menuju lantai 2 rusak hari ini",
        description:
          "Pintu lift ditutup papan perbaikan; pengunjung kursi roda diarahkan lewat ramp luar.",
      },
      repo
    );

    expect(res.ok).toBe(true);
    expect(getLastCreated()).toMatchObject({
      isTemporary: true,
      durationHours: 72,
      category: "ELEVATOR_OR_LIFT",
      severity: "CRITICAL",
    });
  });

  it("menetapkan expiresAt saat admin menyetujui Temporary Alert dan menandai RESOLVED saat selesai", async () => {
    const { repo, getStatus, getLastUpdated } = makeFakeIssueRepo(
      IssueStatus.PENDING
    );
    const fixedNow = new Date("2026-12-24T10:00:00.000Z");

    const approved = await approveIssueReportService(
      ADMIN,
      { issueId: "issue_1" },
      repo,
      fixedNow
    );
    expect(approved.ok).toBe(true);
    expect(getStatus()).toBe(IssueStatus.APPROVED);
    if (approved.ok) {
      expect(approved.data.expiresAt).toBe("2026-12-26T10:00:00.000Z");
    }

    const resolved = await resolveIssueReportService(
      ADMIN,
      { issueId: "issue_1" },
      repo,
      fixedNow
    );
    expect(resolved.ok).toBe(true);
    expect(getStatus()).toBe(IssueStatus.RESOLVED);
    expect(getLastUpdated()).toMatchObject({ status: IssueStatus.RESOLVED });

    const rejectAfterResolve = await rejectIssueReportService(
      ADMIN,
      { issueId: "issue_1" },
      repo
    );
    expect(rejectAfterResolve.ok).toBe(false);
    if (!rejectAfterResolve.ok) expect(rejectAfterResolve.error.code).toBe("CONFLICT");
  });

  it("menghitung penalti skor real-time secara deterministik dengan batas maksimal 35 poin", () => {
    const penalty = calculateActiveIssuePenalty([
      { severity: "CRITICAL" },
      { severity: "MODERATE" },
      { severity: "CRITICAL" },
    ]);
    expect(penalty).toBe(35); // 15 + 7 + 15 = 37 -> capped at 35

    expect(applyIssuePenaltyToScore(82, 15)).toBe(67);
    expect(applyIssuePenaltyToScore(10, 15)).toBe(0);
    expect(applyIssuePenaltyToScore(null, 15)).toBeNull();
  });
});
