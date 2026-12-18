import { describe, expect, it } from "vitest";
import { PlaceStatus, SubmissionStatus } from "@prisma/client";
import type { SessionUser } from "@/server/auth-guards";
import {
  DUPLICATE_PROXIMITY_METERS,
  haversineDistanceMeters,
} from "@/server/moderation/geo";
import {
  approvePlaceService,
  approveSubmissionService,
  rejectPlaceService,
  rejectSubmissionService,
  type ModerationRepo,
} from "@/server/moderation/service";

const ADMIN_USER: SessionUser = {
  id: "admin_1",
  name: "Admin AksesKu",
  email: "admin@example.test",
  role: "ADMIN",
};

const CONTRIBUTOR_USER: SessionUser = {
  id: "user_1",
  name: "Budi",
  email: "budi@example.test",
  role: "CONTRIBUTOR",
};

function createInMemoryModerationRepo() {
  const submissions = new Map<
    string,
    { id: string; placeId: string; userId: string; status: SubmissionStatus }
  >([
    [
      "sub_pending",
      {
        id: "sub_pending",
        placeId: "place_1",
        userId: "user_1",
        status: SubmissionStatus.PENDING,
      },
    ],
    [
      "sub_approved",
      {
        id: "sub_approved",
        placeId: "place_1",
        userId: "user_2",
        status: SubmissionStatus.APPROVED,
      },
    ],
    [
      "sub_superseded",
      {
        id: "sub_superseded",
        placeId: "place_1",
        userId: "user_1",
        status: SubmissionStatus.SUPERSEDED,
      },
    ],
  ]);

  const places = new Map<string, { id: string; status: PlaceStatus }>([
    ["place_pending", { id: "place_pending", status: PlaceStatus.PENDING }],
    ["place_approved", { id: "place_approved", status: PlaceStatus.APPROVED }],
  ]);

  const recalculatedPlaceIds: string[] = [];

  const repo: ModerationRepo = {
    async findSubmissionById(id) {
      return submissions.get(id) ?? null;
    },
    async approveSubmissionAndRecalculate({ submissionId, placeId }) {
      const target = submissions.get(submissionId);
      if (target) {
        target.status = SubmissionStatus.APPROVED;
      }
      recalculatedPlaceIds.push(placeId);
    },
    async rejectSubmissionAndMaybeRecalculate({
      submissionId,
      placeId,
      wasApproved,
    }) {
      const target = submissions.get(submissionId);
      if (target) {
        target.status = SubmissionStatus.REJECTED;
      }
      if (wasApproved) {
        recalculatedPlaceIds.push(placeId);
      }
    },
    async findPlaceById(id) {
      return places.get(id) ?? null;
    },
    async updatePlaceStatus(placeId, status) {
      const target = places.get(placeId);
      if (target) {
        target.status = status;
      }
    },
  };

  return { repo, submissions, places, recalculatedPlaceIds };
}

describe("Moderation authorization & business rules (Hari 6 BE)", () => {
  it("rejects guest and non-admin (CONTRIBUTOR) on all moderation actions", async () => {
    const { repo, recalculatedPlaceIds } = createInMemoryModerationRepo();

    const guestApproveSub = await approveSubmissionService(
      null,
      { submissionId: "sub_pending" },
      repo
    );
    expect(guestApproveSub.ok).toBe(false);
    if (!guestApproveSub.ok) {
      expect(guestApproveSub.error.code).toBe("UNAUTHORIZED");
    }

    const contribApproveSub = await approveSubmissionService(
      CONTRIBUTOR_USER,
      { submissionId: "sub_pending" },
      repo
    );
    expect(contribApproveSub.ok).toBe(false);
    if (!contribApproveSub.ok) {
      expect(contribApproveSub.error.code).toBe("FORBIDDEN");
    }

    const contribRejectSub = await rejectSubmissionService(
      CONTRIBUTOR_USER,
      { submissionId: "sub_pending" },
      repo
    );
    expect(contribRejectSub.ok).toBe(false);
    if (!contribRejectSub.ok) {
      expect(contribRejectSub.error.code).toBe("FORBIDDEN");
    }

    const contribApprovePlace = await approvePlaceService(
      CONTRIBUTOR_USER,
      { placeId: "place_pending" },
      repo
    );
    expect(contribApprovePlace.ok).toBe(false);
    if (!contribApprovePlace.ok) {
      expect(contribApprovePlace.error.code).toBe("FORBIDDEN");
    }

    const contribRejectPlace = await rejectPlaceService(
      CONTRIBUTOR_USER,
      { placeId: "place_pending" },
      repo
    );
    expect(contribRejectPlace.ok).toBe(false);
    if (!contribRejectPlace.ok) {
      expect(contribRejectPlace.error.code).toBe("FORBIDDEN");
    }

    expect(recalculatedPlaceIds).toHaveLength(0);
  });

  it("approves PENDING submission, recalculates PlaceScore, and is idempotent on repeat", async () => {
    const { repo, submissions, recalculatedPlaceIds } =
      createInMemoryModerationRepo();

    const first = await approveSubmissionService(
      ADMIN_USER,
      { submissionId: "sub_pending" },
      repo
    );
    expect(first.ok).toBe(true);
    expect(submissions.get("sub_pending")?.status).toBe(SubmissionStatus.APPROVED);
    expect(recalculatedPlaceIds).toEqual(["place_1"]);

    // Panggilan kedua harus idempotent (tidak memicu recalculate ganda)
    const second = await approveSubmissionService(
      ADMIN_USER,
      { submissionId: "sub_pending" },
      repo
    );
    expect(second.ok).toBe(true);
    expect(recalculatedPlaceIds).toEqual(["place_1"]);
  });

  it("rejects approving a SUPERSEDED submission with CONFLICT", async () => {
    const { repo, recalculatedPlaceIds } = createInMemoryModerationRepo();

    const res = await approveSubmissionService(
      ADMIN_USER,
      { submissionId: "sub_superseded" },
      repo
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("CONFLICT");
    }
    expect(recalculatedPlaceIds).toHaveLength(0);
  });

  it("rejects PENDING submission without recalculating score, but recalculates when rejecting an APPROVED submission", async () => {
    const { repo, submissions, recalculatedPlaceIds } =
      createInMemoryModerationRepo();

    const rejectPending = await rejectSubmissionService(
      ADMIN_USER,
      { submissionId: "sub_pending" },
      repo
    );
    expect(rejectPending.ok).toBe(true);
    expect(submissions.get("sub_pending")?.status).toBe(SubmissionStatus.REJECTED);
    expect(recalculatedPlaceIds).toHaveLength(0);

    const rejectApproved = await rejectSubmissionService(
      ADMIN_USER,
      { submissionId: "sub_approved" },
      repo
    );
    expect(rejectApproved.ok).toBe(true);
    expect(submissions.get("sub_approved")?.status).toBe(SubmissionStatus.REJECTED);
    expect(recalculatedPlaceIds).toEqual(["place_1"]);
  });

  it("approves and rejects places cleanly without fabricating scores and preserves idempotency", async () => {
    const { repo, places, recalculatedPlaceIds } = createInMemoryModerationRepo();

    const approveRes = await approvePlaceService(
      ADMIN_USER,
      { placeId: "place_pending" },
      repo
    );
    expect(approveRes.ok).toBe(true);
    expect(places.get("place_pending")?.status).toBe(PlaceStatus.APPROVED);
    expect(recalculatedPlaceIds).toHaveLength(0);

    // Idempotent approve
    const approveAgain = await approvePlaceService(
      ADMIN_USER,
      { placeId: "place_pending" },
      repo
    );
    expect(approveAgain.ok).toBe(true);

    const rejectRes = await rejectPlaceService(
      ADMIN_USER,
      { placeId: "place_approved" },
      repo
    );
    expect(rejectRes.ok).toBe(true);
    expect(places.get("place_approved")?.status).toBe(PlaceStatus.REJECTED);
  });

  it("detects nearby potential duplicate locations accurately with haversineDistanceMeters", () => {
    // ~44 meter jaraknya (< 100 m -> terdeteksi sebagai potensi duplikat)
    const closeDistance = haversineDistanceMeters(
      -6.3274,
      108.3249,
      -6.3278,
      108.3249
    );
    expect(closeDistance).toBeLessThan(DUPLICATE_PROXIMITY_METERS);

    // ~1.1 km jaraknya (> 100 m -> bukan duplikat)
    const farDistance = haversineDistanceMeters(
      -6.3274,
      108.3249,
      -6.3374,
      108.3249
    );
    expect(farDistance).toBeGreaterThan(DUPLICATE_PROXIMITY_METERS);
  });
});
