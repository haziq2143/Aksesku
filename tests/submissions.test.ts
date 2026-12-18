import { describe, expect, it } from "vitest";
import { PlaceStatus, SubmissionStatus } from "@prisma/client";
import type { SessionUser } from "@/server/auth-guards";
import {
  proposePlaceService,
  registerUserService,
  submitChecklistService,
  type ProposePlaceRepo,
  type RegisterUserRepo,
  type SubmitChecklistRepo,
} from "@/server/submissions/service";
import { RATE_LIMITS } from "@/server/submissions/rate-limit";

const CONTRIBUTOR_USER: SessionUser = {
  id: "cm4user_contributor",
  name: "Budi Kontributor",
  email: "budi@example.test",
  role: "CONTRIBUTOR",
};

const OTHER_USER: SessionUser = {
  id: "cm4user_other",
  name: "Siti Kontributor",
  email: "siti@example.test",
  role: "CONTRIBUTOR",
};

function createInMemoryChecklistRepo(initial?: {
  recentCount?: number;
  places?: Record<string, PlaceStatus>;
  existingSubmissions?: Array<{
    id: string;
    userId: string;
    placeId: string;
    status: SubmissionStatus;
  }>;
}) {
  const places = new Map<string, PlaceStatus>(
    Object.entries(
      initial?.places ?? {
        place_approved: PlaceStatus.APPROVED,
        place_pending: PlaceStatus.PENDING,
        place_rejected: PlaceStatus.REJECTED,
      }
    )
  );

  const submissions = [...(initial?.existingSubmissions ?? [])];
  let seq = submissions.length + 1;

  const repo: SubmitChecklistRepo = {
    async countRecentSubmissions() {
      return initial?.recentCount ?? 0;
    },
    async findPlaceStatus(placeId) {
      const status = places.get(placeId);
      return status ? { id: placeId, status } : null;
    },
    async findActiveCriteriaByCodes(codes) {
      return codes.map((code) => ({ id: `crit_${code}`, code }));
    },
    async createSubmissionWithSupersede({ userId, placeId }) {
      let supersededCount = 0;
      for (const sub of submissions) {
        if (
          sub.userId === userId &&
          sub.placeId === placeId &&
          sub.status === SubmissionStatus.PENDING
        ) {
          sub.status = SubmissionStatus.SUPERSEDED;
          supersededCount += 1;
        }
      }

      const id = `sub_${seq++}`;
      submissions.push({
        id,
        userId,
        placeId,
        status: SubmissionStatus.PENDING,
      });

      return { submissionId: id, supersededCount };
    },
  };

  return { repo, submissions };
}

describe("submitChecklistService (FR-04, FR-06, FR-09, rate limit, security)", () => {
  it("creates a PENDING submission on valid input", async () => {
    const { repo, submissions } = createInMemoryChecklistRepo();

    const result = await submitChecklistService(
      CONTRIBUTOR_USER,
      {
        placeId: "place_approved",
        answers: {
          A1: "yes",
          A2: "partial",
          D1: "no",
          F2: "unknown",
        },
        notes: "  Ramp pintu utama sudah landai.  ",
      },
      repo
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.status).toBe("pending");
      expect(result.data.supersededCount).toBe(0);
    }
    expect(submissions).toHaveLength(1);
    expect(submissions[0].status).toBe(SubmissionStatus.PENDING);
  });

  it("rejects guest (null user) with UNAUTHORIZED", async () => {
    const { repo } = createInMemoryChecklistRepo();
    const result = await submitChecklistService(
      null,
      { placeId: "place_approved", answers: { A1: "yes" } },
      repo
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("UNAUTHORIZED");
    }
  });

  it("rejects unknown criterion codes, all-UNKNOWN answers, and overly long notes", async () => {
    const { repo } = createInMemoryChecklistRepo();

    const unknownCodeRes = await submitChecklistService(
      CONTRIBUTOR_USER,
      { placeId: "place_approved", answers: { Z9: "yes" } },
      repo
    );
    expect(unknownCodeRes.ok).toBe(false);
    if (!unknownCodeRes.ok) {
      expect(unknownCodeRes.error.code).toBe("VALIDATION_ERROR");
      expect(unknownCodeRes.error.fieldErrors?.["answers.Z9"]).toBeDefined();
    }

    const allUnknownRes = await submitChecklistService(
      CONTRIBUTOR_USER,
      { placeId: "place_approved", answers: { A1: "unknown", B1: "unknown" } },
      repo
    );
    expect(allUnknownRes.ok).toBe(false);
    if (!allUnknownRes.ok) {
      expect(allUnknownRes.error.code).toBe("VALIDATION_ERROR");
      expect(allUnknownRes.error.fieldErrors?.answers).toBeDefined();
    }

    const longNotesRes = await submitChecklistService(
      CONTRIBUTOR_USER,
      {
        placeId: "place_approved",
        answers: { A1: "yes" },
        notes: "a".repeat(1001),
      },
      repo
    );
    expect(longNotesRes.ok).toBe(false);
    if (!longNotesRes.ok) {
      expect(longNotesRes.error.code).toBe("VALIDATION_ERROR");
      expect(longNotesRes.error.fieldErrors?.notes).toBeDefined();
    }
  });

  it("rejects submissions when hourly rate limit is reached", async () => {
    const { repo } = createInMemoryChecklistRepo({
      recentCount: RATE_LIMITS.maxSubmissionsPerHour,
    });

    const result = await submitChecklistService(
      CONTRIBUTOR_USER,
      { placeId: "place_approved", answers: { A1: "yes" } },
      repo
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("RATE_LIMITED");
    }
  });

  it("rejects submitting checklist for a PENDING, REJECTED, or missing Place", async () => {
    const { repo } = createInMemoryChecklistRepo();

    const pendingRes = await submitChecklistService(
      CONTRIBUTOR_USER,
      { placeId: "place_pending", answers: { A1: "yes" } },
      repo
    );
    expect(pendingRes.ok).toBe(false);
    if (!pendingRes.ok) {
      expect(pendingRes.error.code).toBe("CONFLICT");
    }

    const rejectedRes = await submitChecklistService(
      CONTRIBUTOR_USER,
      { placeId: "place_rejected", answers: { A1: "yes" } },
      repo
    );
    expect(rejectedRes.ok).toBe(false);
    if (!rejectedRes.ok) {
      expect(rejectedRes.error.code).toBe("CONFLICT");
    }

    const missingRes = await submitChecklistService(
      CONTRIBUTOR_USER,
      { placeId: "place_missing", answers: { A1: "yes" } },
      repo
    );
    expect(missingRes.ok).toBe(false);
    if (!missingRes.ok) {
      expect(missingRes.error.code).toBe("NOT_FOUND");
    }
  });

  it("enforces FR-09 anti-orphan-score: supersedes previous PENDING only, keeping prior APPROVED intact until admin approves revision", async () => {
    const { repo, submissions } = createInMemoryChecklistRepo({
      existingSubmissions: [
        {
          id: "sub_old_approved",
          userId: CONTRIBUTOR_USER.id,
          placeId: "place_approved",
          status: SubmissionStatus.APPROVED,
        },
        {
          id: "sub_old_pending",
          userId: CONTRIBUTOR_USER.id,
          placeId: "place_approved",
          status: SubmissionStatus.PENDING,
        },
        {
          id: "sub_other_user",
          userId: OTHER_USER.id,
          placeId: "place_approved",
          status: SubmissionStatus.PENDING,
        },
      ],
    });

    const result = await submitChecklistService(
      CONTRIBUTOR_USER,
      { placeId: "place_approved", answers: { A1: "yes", C1: "no" } },
      repo
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.supersededCount).toBe(1);
    }

    // Riwayat tetap 4 baris (tidak dihapus):
    // - PENDING lama milik user -> SUPERSEDED
    // - APPROVED lama milik user -> tetap APPROVED (baru jadi SUPERSEDED saat admin approve revisi)
    // - PENDING milik user lain -> tetap PENDING
    expect(submissions).toHaveLength(4);
    expect(submissions.find((s) => s.id === "sub_old_pending")?.status).toBe(
      SubmissionStatus.SUPERSEDED
    );
    expect(submissions.find((s) => s.id === "sub_old_approved")?.status).toBe(
      SubmissionStatus.APPROVED
    );
    expect(submissions.find((s) => s.id === "sub_other_user")?.status).toBe(
      SubmissionStatus.PENDING
    );
    expect(submissions[3].status).toBe(SubmissionStatus.PENDING);
  });
});

describe("proposePlaceService (FR-05, rate limit, mass assignment safety)", () => {
  function createInMemoryPlaceRepo(recentCount = 0) {
    const created: Array<{
      name: string;
      categoryId: string;
      address: string | null;
      latitude: number;
      longitude: number;
      createdById: string;
    }> = [];

    const repo: ProposePlaceRepo = {
      async countRecentPlaceProposals() {
        return recentCount;
      },
      async findActiveCategoryById(categoryId) {
        return categoryId === "cat_rs" ? { id: "cat_rs" } : null;
      },
      async createPendingPlace(data) {
        created.push(data);
        return { id: `place_new_${created.length}` };
      },
    };

    return { repo, created };
  }

  it("creates a PENDING FIELD place using session user id and ignores spoofed client fields", async () => {
    const { repo, created } = createInMemoryPlaceRepo();

    const result = await proposePlaceService(
      CONTRIBUTOR_USER,
      {
        name: "  Puskesmas Contoh Baru  ",
        categoryId: "cat_rs",
        address: "Jl. Contoh No. 12",
        lat: -6.3274,
        lng: 108.3249,
        // Percobaan mass-assignment yang wajib diabaikan:
        status: "APPROVED",
        source: "OSM",
        createdById: "spoofed_admin_id",
      },
      repo
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.status).toBe("pending");
    }
    expect(created).toHaveLength(1);
    expect(created[0]).toEqual({
      name: "Puskesmas Contoh Baru",
      categoryId: "cat_rs",
      address: "Jl. Contoh No. 12",
      latitude: -6.3274,
      longitude: 108.3249,
      createdById: CONTRIBUTOR_USER.id,
    });
  });

  it("rejects guest, invalid coordinates, unknown category, and daily rate limit", async () => {
    const { repo } = createInMemoryPlaceRepo();

    const guestRes = await proposePlaceService(
      null,
      { name: "Tempat X", categoryId: "cat_rs", lat: -6.3, lng: 108.3 },
      repo
    );
    expect(guestRes.ok).toBe(false);
    if (!guestRes.ok) expect(guestRes.error.code).toBe("UNAUTHORIZED");

    const badCoordRes = await proposePlaceService(
      CONTRIBUTOR_USER,
      { name: "Tempat X", categoryId: "cat_rs", lat: 120, lng: 108.3 },
      repo
    );
    expect(badCoordRes.ok).toBe(false);
    if (!badCoordRes.ok) {
      expect(badCoordRes.error.code).toBe("VALIDATION_ERROR");
      expect(badCoordRes.error.fieldErrors?.lat).toBeDefined();
    }

    const badCatRes = await proposePlaceService(
      CONTRIBUTOR_USER,
      { name: "Tempat X", categoryId: "cat_tidak_ada", lat: -6.3, lng: 108.3 },
      repo
    );
    expect(badCatRes.ok).toBe(false);
    if (!badCatRes.ok) {
      expect(badCatRes.error.code).toBe("VALIDATION_ERROR");
      expect(badCatRes.error.fieldErrors?.categoryId).toBeDefined();
    }

    const { repo: limitedRepo } = createInMemoryPlaceRepo(
      RATE_LIMITS.maxPlaceProposalsPerDay
    );
    const limitRes = await proposePlaceService(
      CONTRIBUTOR_USER,
      { name: "Tempat X", categoryId: "cat_rs", lat: -6.3, lng: 108.3 },
      limitedRepo
    );
    expect(limitRes.ok).toBe(false);
    if (!limitRes.ok) expect(limitRes.error.code).toBe("RATE_LIMITED");
  });
});

describe("registerUserService", () => {
  it("registers a contributor with hashed password and rejects duplicate email", async () => {
    const users = new Map<string, { id: string; passwordHash: string }>();
    const repo: RegisterUserRepo = {
      async findUserByEmail(email) {
        const found = users.get(email);
        return found ? { id: found.id } : null;
      },
      async createContributor(data) {
        const id = `user_${users.size + 1}`;
        users.set(data.email, { id, passwordHash: data.passwordHash });
        return { id };
      },
    };

    const fakeHash = async (p: string) => `hashed:${p}`;

    const okRes = await registerUserService(
      {
        name: "Rina Penguji",
        email: "Rina@Example.TEST",
        password: "PasswordKuat123",
      },
      repo,
      fakeHash
    );
    expect(okRes.ok).toBe(true);
    expect(users.get("rina@example.test")?.passwordHash).toBe(
      "hashed:PasswordKuat123"
    );

    const dupRes = await registerUserService(
      {
        name: "Rina Kedua",
        email: "rina@example.test",
        password: "PasswordKuat456",
      },
      repo,
      fakeHash
    );
    expect(dupRes.ok).toBe(false);
    if (!dupRes.ok) {
      expect(dupRes.error.code).toBe("CONFLICT");
      expect(dupRes.error.fieldErrors?.email).toBeDefined();
    }

    const weakPwdRes = await registerUserService(
      { name: "A", email: "bukan-email", password: "123" },
      repo,
      fakeHash
    );
    expect(weakPwdRes.ok).toBe(false);
    if (!weakPwdRes.ok) {
      expect(weakPwdRes.error.code).toBe("VALIDATION_ERROR");
      expect(weakPwdRes.error.fieldErrors?.name).toBeDefined();
      expect(weakPwdRes.error.fieldErrors?.email).toBeDefined();
      expect(weakPwdRes.error.fieldErrors?.password).toBeDefined();
    }
  });
});
