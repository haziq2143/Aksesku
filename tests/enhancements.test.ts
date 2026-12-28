import { describe, expect, it } from "vitest";
import { IssueStatus, PlaceStatus, SubmissionStatus } from "@prisma/client";
import type { SessionUser } from "@/server/auth-guards";
import { checkAiAuditRateLimit, RATE_LIMITS } from "@/server/submissions/rate-limit";
import {
  rejectPlaceService,
  rejectSubmissionService,
  type ModerationRepo,
} from "@/server/moderation/service";
import {
  rejectIssueReportService,
  createIssueReportService,
  type IssueReportRepo,
} from "@/server/issues/service";
import { proposePlaceSchema } from "@/server/submissions/schemas";
import { MAX_ISSUE_PHOTO_DATA_URL_LENGTH } from "@/server/issues/schemas";
import { calculatePlaceScores } from "@/server/score/ScoreService";
import { parsePlacesQuery } from "@/server/places/places-query-schema";

const ADMIN: SessionUser = {
  id: "admin_rl",
  name: "Admin Test",
  email: "admin-rl@example.test",
  role: "ADMIN",
};

describe("AI audit rate limit & rejection reviewNote", () => {
  it("blocks /api/ai/audit-photo requests after maxAiAuditsPerHour within 1 hour", () => {
    const userId = `rl_user_${Date.now()}`;
    const baseMs = 1_800_000_000_000;

    for (let i = 0; i < RATE_LIMITS.maxAiAuditsPerHour; i++) {
      const res = checkAiAuditRateLimit(userId, baseMs + i * 1000);
      expect(res.allowed).toBe(true);
    }

    const blocked = checkAiAuditRateLimit(userId, baseMs + 20_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // After 1 hour window expires, requests are allowed again
    const reset = checkAiAuditRateLimit(
      userId,
      baseMs + RATE_LIMITS.aiAuditWindowMs + 1000
    );
    expect(reset.allowed).toBe(true);
  });

  it("passes trimmed reviewNote when rejecting submissions, places, and issues", async () => {
    let savedSubNote: string | null | undefined;
    let savedPlaceNote: string | null | undefined;
    let savedIssueNote: string | null | undefined;

    const modRepo: ModerationRepo = {
      approveSubmissionAndRecalculate: async () => ({
        status: "approved",
        placeId: "p1",
        alreadyApproved: false,
      }),
      rejectSubmissionAndMaybeRecalculate: async ({ reviewNote }) => {
        savedSubNote = reviewNote;
        return { status: "rejected", placeId: "p1", alreadyRejected: false };
      },
      updatePlaceStatus: async (_id, status, reviewNote) => {
        if (status === PlaceStatus.REJECTED) {
          savedPlaceNote = reviewNote;
        }
        return { found: true, transitioned: true };
      },
    };

    const issueRepo: IssueReportRepo = {
      findApprovedPlace: async () => ({ id: "p1" }),
      countRecentIssuesByUser: async () => 0,
      createIssueReport: async () => ({ id: "i1" }),
      findIssueById: async () => ({
        id: "i1",
        placeId: "p1",
        status: IssueStatus.PENDING,
        isTemporary: true,
        durationHours: 48,
      }),
      updateIssueStatus: async ({ reviewNote }) => {
        savedIssueNote = reviewNote;
      },
    };

    const subRes = await rejectSubmissionService(
      ADMIN,
      { submissionId: "s1", reviewNote: "  Foto kurang jelas  " },
      modRepo
    );
    expect(subRes.ok).toBe(true);
    expect(savedSubNote).toBe("Foto kurang jelas");

    const placeRes = await rejectPlaceService(
      ADMIN,
      { placeId: "p1", reviewNote: "Lokasi duplikat" },
      modRepo
    );
    expect(placeRes.ok).toBe(true);
    expect(savedPlaceNote).toBe("Lokasi duplikat");

    const issueRes = await rejectIssueReportService(
      ADMIN,
      { issueId: "i1", reviewNote: "Informasi belum lengkap" },
      issueRepo
    );
    expect(issueRes.ok).toBe(true);
    expect(savedIssueNote).toBe("Informasi belum lengkap");

    // Empty note normalizes to null
    const emptyRes = await rejectSubmissionService(
      ADMIN,
      { submissionId: "s2", reviewNote: "   " },
      modRepo
    );
    expect(emptyRes.ok).toBe(true);
    expect(savedSubNote).toBeNull();

    // Ensure enum reference kept clean
    expect(SubmissionStatus.REJECTED).toBe("REJECTED");
  });

  it("validates optional issue photo data URLs safely", async () => {
    let savedPhoto: string | null | undefined;
    const repo: IssueReportRepo = {
      findApprovedPlace: async () => ({ id: "p1" }),
      countRecentIssuesByUser: async () => 0,
      createIssueReport: async ({ photoDataUrl }) => {
        savedPhoto = photoDataUrl;
        return { id: "i_photo" };
      },
      findIssueById: async () => null,
      updateIssueStatus: async () => {},
    };

    const contributor: SessionUser = {
      id: "user_photo",
      name: "Budi",
      email: "budi-photo@example.test",
      role: "CONTRIBUTOR",
    };

    const basePayload = {
      placeId: "p1",
      category: "elevator_or_lift",
      severity: "critical",
      isTemporary: true,
      durationHours: 48 as const,
      title: "Lift utama sedang mati",
      description: "Lift menuju lantai 2 mati sejak pagi di dekat lobby utara.",
    };

    const validJpeg = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/";
    const okRes = await createIssueReportService(
      contributor,
      { ...basePayload, photoDataUrl: validJpeg },
      repo
    );
    expect(okRes.ok).toBe(true);
    expect(savedPhoto).toBe(validJpeg);

    // Reject SVG (XSS risk)
    const svgRes = await createIssueReportService(
      contributor,
      {
        ...basePayload,
        photoDataUrl: "data:image/svg+xml;base64,PHN2Zz48c2NyaXB0Pjwvc2NyaXB0Pjwvc3ZnPg==",
      },
      repo
    );
    expect(svgRes.ok).toBe(false);

    // Reject oversized data URL
    const hugeDataUrl = `data:image/jpeg;base64,${"A".repeat(
      MAX_ISSUE_PHOTO_DATA_URL_LENGTH + 10
    )}`;
    const hugeRes = await createIssueReportService(
      contributor,
      { ...basePayload, photoDataUrl: hugeDataUrl },
      repo
    );
    expect(hugeRes.ok).toBe(false);
  });

  it("rejects empty, whitespace, null, and Null Island (0, 0) place coordinates", () => {
    const base = {
      name: "Untad",
      categoryId: "cat_kampus",
    };

    expect(proposePlaceSchema.safeParse({ ...base, lat: "", lng: "" }).success).toBe(false);
    expect(proposePlaceSchema.safeParse({ ...base, lat: "   ", lng: "119.89" }).success).toBe(false);
    expect(proposePlaceSchema.safeParse({ ...base, lat: null, lng: null }).success).toBe(false);
    expect(proposePlaceSchema.safeParse({ ...base, lat: 0, lng: 0 }).success).toBe(false);
    expect(proposePlaceSchema.safeParse({ ...base, lat: -0.8364, lng: 119.8936 }).success).toBe(true);
  });

  it("gives Level 2 trusted contributors 2x weight in consensus score", () => {
    const result = calculatePlaceScores([
      {
        id: "s_lvl1",
        userId: "u_lvl1",
        status: "APPROVED",
        createdAt: "2026-12-28T00:00:00.000Z",
        userRole: "CONTRIBUTOR",
        userTrustLevel: 1,
        answers: [{ criterionCode: "A1", value: "NO" }],
      },
      {
        id: "s_lvl2",
        userId: "u_lvl2",
        status: "APPROVED",
        createdAt: "2026-12-28T00:00:00.000Z",
        userRole: "CONTRIBUTOR",
        userTrustLevel: 2,
        answers: [{ criterionCode: "A1", value: "YES" }],
      },
    ]);

    // Weighted average: (1.0 * 0 + 2.0 * 1) / (1.0 + 2.0) = 0.6667
    expect(result.itemConsensus.A1).toBeCloseTo(2 / 3, 2);
  });

  it("parses optional province filter slug cleanly", () => {
    const ok = parsePlacesQuery({ province: " DKI-Jakarta " });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.data.province).toBe("dki-jakarta");

    const empty = parsePlacesQuery({ province: "   " });
    expect(empty.ok).toBe(true);
    if (empty.ok) expect(empty.data.province).toBeUndefined();
  });
});
