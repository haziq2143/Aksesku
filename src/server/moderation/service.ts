import {
  PlaceStatus,
  SubmissionStatus,
  type PrismaClient,
} from "@prisma/client";
import { z } from "zod";
import {
  actionErr,
  actionOk,
  toFieldErrors,
  type ActionResult,
} from "@/server/action-result";
import type { SessionUser } from "@/server/auth-guards";
import { recalculatePlace } from "@/server/score/recalculatePlace";

const submissionIdSchema = z.object({
  submissionId: z
    .string({ message: "ID kontribusi wajib diisi." })
    .trim()
    .min(1, "ID kontribusi tidak valid."),
});

const placeIdSchema = z.object({
  placeId: z
    .string({ message: "ID lokasi wajib diisi." })
    .trim()
    .min(1, "ID lokasi tidak valid."),
});

export type SubmissionModerationInput = z.infer<typeof submissionIdSchema>;
export type PlaceModerationInput = z.infer<typeof placeIdSchema>;

export type ModerationRepo = {
  findSubmissionById(id: string): Promise<{
    id: string;
    placeId: string;
    userId: string;
    status: SubmissionStatus;
  } | null>;
  approveSubmissionAndRecalculate(params: {
    submissionId: string;
    placeId: string;
    userId: string;
  }): Promise<void>;
  rejectSubmissionAndMaybeRecalculate(params: {
    submissionId: string;
    placeId: string;
    wasApproved: boolean;
  }): Promise<void>;
  findPlaceById(id: string): Promise<{
    id: string;
    status: PlaceStatus;
  } | null>;
  updatePlaceStatus(placeId: string, status: PlaceStatus): Promise<void>;
};

export function createPrismaModerationRepo(db: PrismaClient): ModerationRepo {
  return {
    findSubmissionById: (id) =>
      db.submission.findUnique({
        where: { id },
        select: {
          id: true,
          placeId: true,
          userId: true,
          status: true,
        },
      }),

    approveSubmissionAndRecalculate: async ({
      submissionId,
      placeId,
      userId,
    }) => {
      await db.$transaction(async (tx) => {
        // Pastikan FR-09: tidak ada submission APPROVED lain milik user+place sama
        await tx.submission.updateMany({
          where: {
            userId,
            placeId,
            status: SubmissionStatus.APPROVED,
            id: { not: submissionId },
          },
          data: {
            status: SubmissionStatus.SUPERSEDED,
          },
        });

        await tx.submission.update({
          where: { id: submissionId },
          data: { status: SubmissionStatus.APPROVED },
        });

        await recalculatePlace(placeId, tx);
      });
    },

    rejectSubmissionAndMaybeRecalculate: async ({
      submissionId,
      placeId,
      wasApproved,
    }) => {
      await db.$transaction(async (tx) => {
        await tx.submission.update({
          where: { id: submissionId },
          data: { status: SubmissionStatus.REJECTED },
        });

        if (wasApproved) {
          await recalculatePlace(placeId, tx);
        }
      });
    },

    findPlaceById: (id) =>
      db.place.findUnique({
        where: { id },
        select: { id: true, status: true },
      }),

    updatePlaceStatus: async (placeId, status) => {
      await db.place.update({
        where: { id: placeId },
        data: { status },
      });
    },
  };
}

function checkAdmin(user: SessionUser | null): ActionResult<never> | null {
  if (!user) {
    return actionErr(
      "UNAUTHORIZED",
      "Silakan masuk sebagai admin untuk melakukan moderasi."
    );
  }
  if (user.role !== "ADMIN") {
    return actionErr("FORBIDDEN", "Aksi moderasi hanya dapat dilakukan oleh admin.");
  }
  return null;
}

export async function approveSubmissionService(
  user: SessionUser | null,
  rawInput: unknown,
  repo: ModerationRepo
): Promise<
  ActionResult<{
    submissionId: string;
    status: "approved";
    placeId: string;
  }>
> {
  const authError = checkAdmin(user);
  if (authError) return authError;

  const parsed = submissionIdSchema.safeParse(rawInput);
  if (!parsed.success) {
    return actionErr(
      "VALIDATION_ERROR",
      "ID kontribusi tidak valid.",
      toFieldErrors(parsed.error)
    );
  }

  const submission = await repo.findSubmissionById(parsed.data.submissionId);
  if (!submission) {
    return actionErr("NOT_FOUND", "Kontribusi tidak ditemukan.");
  }

  if (submission.status === SubmissionStatus.SUPERSEDED) {
    return actionErr(
      "CONFLICT",
      "Kontribusi ini sudah digantikan oleh revisi terbaru dan tidak dapat disetujui."
    );
  }

  // Idempotent bila sudah APPROVED
  if (submission.status === SubmissionStatus.APPROVED) {
    return actionOk(
      {
        submissionId: submission.id,
        status: "approved",
        placeId: submission.placeId,
      },
      "Penilaian sudah disetujui sebelumnya."
    );
  }

  await repo.approveSubmissionAndRecalculate({
    submissionId: submission.id,
    placeId: submission.placeId,
    userId: submission.userId,
  });

  return actionOk(
    {
      submissionId: submission.id,
      status: "approved",
      placeId: submission.placeId,
    },
    "Penilaian disetujui. Skor diperbarui."
  );
}

export async function rejectSubmissionService(
  user: SessionUser | null,
  rawInput: unknown,
  repo: ModerationRepo
): Promise<
  ActionResult<{
    submissionId: string;
    status: "rejected";
    placeId: string;
  }>
> {
  const authError = checkAdmin(user);
  if (authError) return authError;

  const parsed = submissionIdSchema.safeParse(rawInput);
  if (!parsed.success) {
    return actionErr(
      "VALIDATION_ERROR",
      "ID kontribusi tidak valid.",
      toFieldErrors(parsed.error)
    );
  }

  const submission = await repo.findSubmissionById(parsed.data.submissionId);
  if (!submission) {
    return actionErr("NOT_FOUND", "Kontribusi tidak ditemukan.");
  }

  if (submission.status === SubmissionStatus.SUPERSEDED) {
    return actionErr(
      "CONFLICT",
      "Kontribusi yang sudah digantikan tidak perlu ditolak."
    );
  }

  if (submission.status === SubmissionStatus.REJECTED) {
    return actionOk(
      {
        submissionId: submission.id,
        status: "rejected",
        placeId: submission.placeId,
      },
      "Penilaian sudah ditolak sebelumnya."
    );
  }

  await repo.rejectSubmissionAndMaybeRecalculate({
    submissionId: submission.id,
    placeId: submission.placeId,
    wasApproved: submission.status === SubmissionStatus.APPROVED,
  });

  return actionOk(
    {
      submissionId: submission.id,
      status: "rejected",
      placeId: submission.placeId,
    },
    "Penilaian ditolak."
  );
}

export async function approvePlaceService(
  user: SessionUser | null,
  rawInput: unknown,
  repo: ModerationRepo
): Promise<ActionResult<{ placeId: string; status: "approved" }>> {
  const authError = checkAdmin(user);
  if (authError) return authError;

  const parsed = placeIdSchema.safeParse(rawInput);
  if (!parsed.success) {
    return actionErr(
      "VALIDATION_ERROR",
      "ID lokasi tidak valid.",
      toFieldErrors(parsed.error)
    );
  }

  const place = await repo.findPlaceById(parsed.data.placeId);
  if (!place) {
    return actionErr("NOT_FOUND", "Lokasi tidak ditemukan.");
  }

  if (place.status === PlaceStatus.APPROVED) {
    return actionOk(
      { placeId: place.id, status: "approved" },
      "Lokasi sudah disetujui sebelumnya."
    );
  }

  // Place baru yang disetujui tidak diberi skor palsu (tampil "Data belum tersedia")
  await repo.updatePlaceStatus(place.id, PlaceStatus.APPROVED);

  return actionOk(
    { placeId: place.id, status: "approved" },
    "Lokasi disetujui dan kini tampil di peta publik."
  );
}

export async function rejectPlaceService(
  user: SessionUser | null,
  rawInput: unknown,
  repo: ModerationRepo
): Promise<ActionResult<{ placeId: string; status: "rejected" }>> {
  const authError = checkAdmin(user);
  if (authError) return authError;

  const parsed = placeIdSchema.safeParse(rawInput);
  if (!parsed.success) {
    return actionErr(
      "VALIDATION_ERROR",
      "ID lokasi tidak valid.",
      toFieldErrors(parsed.error)
    );
  }

  const place = await repo.findPlaceById(parsed.data.placeId);
  if (!place) {
    return actionErr("NOT_FOUND", "Lokasi tidak ditemukan.");
  }

  if (place.status === PlaceStatus.REJECTED) {
    return actionOk(
      { placeId: place.id, status: "rejected" },
      "Pengajuan lokasi sudah ditolak sebelumnya."
    );
  }

  await repo.updatePlaceStatus(place.id, PlaceStatus.REJECTED);

  return actionOk(
    { placeId: place.id, status: "rejected" },
    "Pengajuan lokasi ditolak."
  );
}
