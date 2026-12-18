import { describe, expect, it } from "vitest";
import { IssueStatus } from "@prisma/client";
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
        ? { id: "issue_1", placeId: "place_ok", status: currentStatus }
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

describe("IssueReport service (P1)", () => {
  it("menolak laporan jika belum login", async () => {
    const { repo } = makeFakeIssueRepo();
    const res = await createIssueReportService(
      null,
      {
        placeId: "place_ok",
        category: "guiding_block",
        severity: "critical",
        title: "Guiding block mengarah ke parit",
        description: "Di sisi utara stasiun jalur pemandu belok ke selokan tanpa penutup.",
      },
      repo
    );

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("UNAUTHORIZED");
  });

  it("memvalidasi panjang judul & deskripsi dan menolak lokasi non-approved", async () => {
    const { repo } = makeFakeIssueRepo();

    const badInput = await createIssueReportService(
      CONTRIBUTOR,
      {
        placeId: "place_ok",
        category: "toilet",
        severity: "moderate",
        title: "abc",
        description: "pendek",
      },
      repo
    );
    expect(badInput.ok).toBe(false);
    if (!badInput.ok) expect(badInput.error.code).toBe("VALIDATION_ERROR");

    const missingPlace = await createIssueReportService(
      CONTRIBUTOR,
      {
        placeId: "place_pending",
        category: "toilet",
        severity: "moderate",
        title: "Toilet disabilitas terkunci",
        description: "Pintu toilet aksesibel di lantai dasar digembok sejak pagi.",
      },
      repo
    );
    expect(missingPlace.ok).toBe(false);
    if (!missingPlace.ok) expect(missingPlace.error.code).toBe("NOT_FOUND");
  });

  it("membuat laporan berstatus PENDING untuk lokasi APPROVED", async () => {
    const { repo, getLastCreated } = makeFakeIssueRepo();
    const res = await createIssueReportService(
      CONTRIBUTOR,
      {
        placeId: "place_ok",
        category: "guiding_block",
        severity: "critical",
        title: "Guiding block putus di dekat pintu selatan",
        description: "Ubin pemandu sepanjang 4 meter lepas dan mengarah ke tiang lampu.",
      },
      repo
    );

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.status).toBe("pending");
      expect(res.data.issueId).toBe("issue_new_1");
    }
    expect(getLastCreated()).toMatchObject({
      placeId: "place_ok",
      userId: CONTRIBUTOR.id,
      category: "GUIDING_BLOCK",
      severity: "CRITICAL",
    });
  });

  it("menerapkan rate limit 10 laporan per 24 jam", async () => {
    const { repo } = makeFakeIssueRepo(IssueStatus.PENDING, 10);
    const res = await createIssueReportService(
      CONTRIBUTOR,
      {
        placeId: "place_ok",
        category: "elevator_or_lift",
        severity: "critical",
        title: "Lift menuju lantai 2 mati",
        description: "Tombol lift tidak merespons dan ada papan perbaikan di depan pintu.",
      },
      repo
    );

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("RATE_LIMITED");
  });

  it("melarang non-admin memoderasi laporan hambatan", async () => {
    const { repo } = makeFakeIssueRepo();
    const res = await approveIssueReportService(
      CONTRIBUTOR,
      { issueId: "issue_1" },
      repo
    );

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("FORBIDDEN");
  });

  it("menjalankan siklus moderasi admin: PENDING -> APPROVED -> RESOLVED + idempotensi", async () => {
    const { repo, getStatus, getLastUpdated } = makeFakeIssueRepo(
      IssueStatus.PENDING
    );

    const approve1 = await approveIssueReportService(
      ADMIN,
      { issueId: "issue_1" },
      repo
    );
    expect(approve1.ok).toBe(true);
    expect(getStatus()).toBe(IssueStatus.APPROVED);

    // Idempotent approve
    const approve2 = await approveIssueReportService(
      ADMIN,
      { issueId: "issue_1" },
      repo
    );
    expect(approve2.ok).toBe(true);

    // Resolve
    const resolved = await resolveIssueReportService(
      ADMIN,
      { issueId: "issue_1" },
      repo
    );
    expect(resolved.ok).toBe(true);
    expect(getStatus()).toBe(IssueStatus.RESOLVED);
    expect(getLastUpdated()).toMatchObject({
      reviewedById: ADMIN.id,
      status: IssueStatus.RESOLVED,
    });

    // Reject after resolved -> CONFLICT
    const rejectAfterResolve = await rejectIssueReportService(
      ADMIN,
      { issueId: "issue_1" },
      repo
    );
    expect(rejectAfterResolve.ok).toBe(false);
    if (!rejectAfterResolve.ok) {
      expect(rejectAfterResolve.error.code).toBe("CONFLICT");
    }
  });
});
