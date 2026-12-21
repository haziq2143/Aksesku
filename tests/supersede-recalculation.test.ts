import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { SubmissionTargetUnavailableError } from "@/server/submissions/service";
import { createPrismaSubmissionRepos } from "@/server/submissions/service";

function createFakeDb(
  supersededCount: number,
  place: { status: string } | null = { status: "APPROVED" }
) {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: "place-1" }]),
    place: {
      findUnique: vi.fn().mockResolvedValue(place),
    },
    submission: {
      updateMany: vi.fn().mockResolvedValue({ count: supersededCount }),
      create: vi.fn().mockResolvedValue({ id: "sub-new" }),
      findMany: vi.fn().mockResolvedValue([]),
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
  };

  const db = {
    $transaction: vi.fn(
      async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)
    ),
  } as unknown as PrismaClient;

  return { db, tx };
}

describe("supersede submission dan PlaceScore", () => {
  it("mengunci baris Place sebelum membaca status dan menghitung ulang PlaceScore dalam transaksi saat ada submission lama di-supersede", async () => {
    const { db, tx } = createFakeDb(1);
    const { checklistRepo } = createPrismaSubmissionRepos(db);

    const result = await checklistRepo.createSubmissionWithSupersede({
      userId: "user-1",
      placeId: "place-1",
      notes: null,
      answers: [],
    });

    expect(result).toEqual({ submissionId: "sub-new", supersededCount: 1 });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.place.findUnique).toHaveBeenCalledWith({
      where: { id: "place-1" },
      select: { status: true },
    });
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.place.findUnique.mock.invocationCallOrder[0]
    );
    expect(tx.place.findUnique.mock.invocationCallOrder[0]).toBeLessThan(
      tx.submission.updateMany.mock.invocationCallOrder[0]
    );
    expect(tx.submission.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.submission.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { placeId: "place-1", status: "APPROVED" },
      })
    );
    expect(tx.placeScore.upsert).toHaveBeenCalledTimes(4);
  });

  it("tidak menghitung ulang bila tidak ada submission yang di-supersede", async () => {
    const { db, tx } = createFakeDb(0);
    const { checklistRepo } = createPrismaSubmissionRepos(db);

    await checklistRepo.createSubmissionWithSupersede({
      userId: "user-1",
      placeId: "place-1",
      notes: null,
      answers: [],
    });

    expect(tx.submission.findMany).not.toHaveBeenCalled();
    expect(tx.placeScore.upsert).not.toHaveBeenCalled();
  });

  it("membatalkan penulisan bila Place hilang atau tidak lagi APPROVED setelah dikunci", async () => {
    for (const [place, reason] of [
      [null, "not_found"],
      [{ status: "PENDING" }, "not_approved"],
      [{ status: "REJECTED" }, "not_approved"],
    ] as const) {
      const { db, tx } = createFakeDb(1, place);
      const { checklistRepo } = createPrismaSubmissionRepos(db);

      let caught: unknown;
      try {
        await checklistRepo.createSubmissionWithSupersede({
          userId: "user-1",
          placeId: "place-1",
          notes: null,
          answers: [],
        });
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(SubmissionTargetUnavailableError);
      expect((caught as SubmissionTargetUnavailableError).reason).toBe(reason);

      expect(tx.submission.updateMany).not.toHaveBeenCalled();
      expect(tx.submission.create).not.toHaveBeenCalled();
      expect(tx.placeScore.upsert).not.toHaveBeenCalled();
    }
  });
});
