import { describe, expect, it, vi } from "vitest";
import { PlaceStatus, SubmissionStatus, type PrismaClient } from "@prisma/client";
import { createPrismaModerationRepo } from "@/server/moderation/service";

function createSubmission(id: string, status: string, overrides?: Record<string, unknown>) {
  return {
    id,
    placeId: "place-1",
    userId: "user-1",
    status: status as SubmissionStatus,
    ...overrides,
  };
}

function createFakeDb(options: {
  initial: Record<string, unknown> | null;
  current: Record<string, unknown> | null;
}) {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: "place-1" }]),
    submission: {
      findUnique: vi
        .fn()
        .mockResolvedValueOnce(options.initial)
        .mockResolvedValueOnce(options.current),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
    profile: {
      findMany: vi.fn().mockResolvedValue([
        { id: "p-wheelchair", code: "WHEELCHAIR" },
        { id: "p-blind", code: "BLIND" },
        { id: "p-deaf", code: "DEAF" },
        { id: "p-elderly", code: "ELDERLY" },
      ]),
    },
    placeScore: {
      upsert: vi.fn().mockResolvedValue({}),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({ trustLevel: 1 }),
      update: vi.fn().mockResolvedValue({}),
    },
    place: {
      count: vi.fn().mockResolvedValue(0),
    },
    issueReport: {
      count: vi.fn().mockResolvedValue(0),
    },
  };

  const db = {
    $transaction: vi.fn(
      async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)
    ),
  } as unknown as PrismaClient;

  return { db, tx };
}

describe("createPrismaModerationRepo (transaksi moderasi)", () => {
  it("approve mengunci Place, membaca ulang submission, lalu menghitung ulang skor", async () => {
    const { db, tx } = createFakeDb({
      initial: { placeId: "place-1" },
      current: createSubmission("sub-1", SubmissionStatus.PENDING),
    });
    const repo = createPrismaModerationRepo(db);

    const outcome = await repo.approveSubmissionAndRecalculate({
      submissionId: "sub-1",
    });

    expect(outcome).toEqual({
      status: "approved",
      placeId: "place-1",
      alreadyApproved: false,
    });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.submission.findUnique).toHaveBeenCalledTimes(2);
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.submission.findUnique.mock.invocationCallOrder[1]
    );
    expect(tx.submission.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: "user-1",
          placeId: "place-1",
          status: "APPROVED",
          id: { not: "sub-1" },
        }),
      })
    );
    expect(tx.submission.update).toHaveBeenCalledWith({
      where: { id: "sub-1" },
      data: { status: SubmissionStatus.APPROVED, reviewNote: null },
    });
    expect(tx.placeScore.upsert).toHaveBeenCalledTimes(4);
  });

  it("approve tidak menghitung ulang bila submission sudah APPROVED", async () => {
    const { db, tx } = createFakeDb({
      initial: { placeId: "place-1" },
      current: createSubmission("sub-1", SubmissionStatus.APPROVED),
    });
    const repo = createPrismaModerationRepo(db);

    const outcome = await repo.approveSubmissionAndRecalculate({
      submissionId: "sub-1",
    });

    expect(outcome).toEqual({
      status: "approved",
      placeId: "place-1",
      alreadyApproved: true,
    });
    expect(tx.submission.update).not.toHaveBeenCalled();
    expect(tx.placeScore.upsert).not.toHaveBeenCalled();
  });

  it("approve menolak submission yang menjadi SUPERSEDED setelah lock", async () => {
    const { db, tx } = createFakeDb({
      initial: { placeId: "place-1" },
      current: createSubmission("sub-1", SubmissionStatus.SUPERSEDED),
    });
    const repo = createPrismaModerationRepo(db);

    const outcome = await repo.approveSubmissionAndRecalculate({
      submissionId: "sub-1",
    });

    expect(outcome).toEqual({ status: "superseded", placeId: "place-1" });
    expect(tx.submission.update).not.toHaveBeenCalled();
    expect(tx.placeScore.upsert).not.toHaveBeenCalled();
  });

  it("reject submission APPROVED menghitung ulang skor; PENDING tidak", async () => {
    const approved = createFakeDb({
      initial: { placeId: "place-1" },
      current: createSubmission("sub-1", SubmissionStatus.APPROVED),
    });
    const approvedOutcome = await createPrismaModerationRepo(
      approved.db
    ).rejectSubmissionAndMaybeRecalculate({ submissionId: "sub-1" });
    expect(approvedOutcome).toEqual({
      status: "rejected",
      placeId: "place-1",
      alreadyRejected: false,
    });
    expect(approved.tx.placeScore.upsert).toHaveBeenCalledTimes(4);

    const pending = createFakeDb({
      initial: { placeId: "place-1" },
      current: createSubmission("sub-1", SubmissionStatus.PENDING),
    });
    const pendingOutcome = await createPrismaModerationRepo(
      pending.db
    ).rejectSubmissionAndMaybeRecalculate({ submissionId: "sub-1" });
    expect(pendingOutcome).toEqual({
      status: "rejected",
      placeId: "place-1",
      alreadyRejected: false,
    });
    expect(pending.tx.submission.update).toHaveBeenCalledWith({
      where: { id: "sub-1" },
      data: { status: SubmissionStatus.REJECTED, reviewNote: null },
    });
    expect(pending.tx.submission.findMany).not.toHaveBeenCalled();
    expect(pending.tx.placeScore.upsert).not.toHaveBeenCalled();
  });

  it("reject tidak mengubah submission SUPERSEDED/REJECTED dan mengembalikan status idempoten", async () => {
    const superseded = createFakeDb({
      initial: { placeId: "place-1" },
      current: createSubmission("sub-1", SubmissionStatus.SUPERSEDED),
    });
    await expect(
      createPrismaModerationRepo(superseded.db).rejectSubmissionAndMaybeRecalculate({
        submissionId: "sub-1",
      })
    ).resolves.toEqual({ status: "superseded", placeId: "place-1" });
    expect(superseded.tx.submission.update).not.toHaveBeenCalled();

    const rejected = createFakeDb({
      initial: { placeId: "place-1" },
      current: createSubmission("sub-1", SubmissionStatus.REJECTED),
    });
    await expect(
      createPrismaModerationRepo(rejected.db).rejectSubmissionAndMaybeRecalculate({
        submissionId: "sub-1",
      })
    ).resolves.toEqual({
      status: "rejected",
      placeId: "place-1",
      alreadyRejected: true,
    });
    expect(rejected.tx.submission.update).not.toHaveBeenCalled();
  });

  it("mengembalikan not_found bila submission hilang pada pembacaan awal atau setelah lock", async () => {
    const initialMissing = createFakeDb({ initial: null, current: null });
    await expect(
      createPrismaModerationRepo(initialMissing.db).approveSubmissionAndRecalculate({
        submissionId: "sub-1",
      })
    ).resolves.toEqual({ status: "not_found" });
    expect(initialMissing.tx.$queryRaw).not.toHaveBeenCalled();

    const goneAfterLock = createFakeDb({
      initial: { placeId: "place-1" },
      current: null,
    });
    await expect(
      createPrismaModerationRepo(goneAfterLock.db).rejectSubmissionAndMaybeRecalculate({
        submissionId: "sub-1",
      })
    ).resolves.toEqual({ status: "not_found" });
    expect(goneAfterLock.tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(goneAfterLock.tx.submission.update).not.toHaveBeenCalled();
  });

  it("updatePlaceStatus memakai updateMany bersyarat dan membedakan transisi, idempoten, dan tidak ditemukan", async () => {
    const tx = {
      place: {
        updateMany: vi
          .fn()
          .mockResolvedValueOnce({ count: 1 })
          .mockResolvedValue({ count: 0 }),
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({ createdById: null })
          .mockResolvedValueOnce({ id: "place-1" })
          .mockResolvedValueOnce(null),
      },
    };
    const db = {
      $transaction: vi.fn(
        async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)
      ),
    } as unknown as PrismaClient;
    const repo = createPrismaModerationRepo(db);

    await expect(repo.updatePlaceStatus("place-1", PlaceStatus.APPROVED)).resolves.toEqual({
      found: true,
      transitioned: true,
    });
    await expect(repo.updatePlaceStatus("place-1", PlaceStatus.APPROVED)).resolves.toEqual({
      found: true,
      transitioned: false,
    });
    await expect(repo.updatePlaceStatus("place-missing", PlaceStatus.APPROVED)).resolves.toEqual({
      found: false,
      transitioned: false,
    });
    expect(tx.place.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: "place-1", status: { not: "APPROVED" } },
      data: { status: "APPROVED", reviewNote: null },
    });
  });
});
