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
import { lockPlaceRow } from "@/server/place-lock";
import { recalculatePlace } from "@/server/score/recalculatePlace";
import { maybePromoteContributorTrustLevel } from "@/server/moderation/trust";

const reviewNoteField = z
  .string()
  .trim()
  .max(400, "Alasan penolakan maksimal 400 karakter.")
  .optional()
  .transform((val) => (val && val.length > 0 ? val : null));

const submissionIdSchema = z.object({
  submissionId: z
    .string({ message: "ID kontribusi wajib diisi." })
    .trim()
    .min(1, "ID kontribusi tidak valid."),
  reviewNote: reviewNoteField,
});

const placeIdSchema = z.object({
  placeId: z
    .string({ message: "ID lokasi wajib diisi." })
    .trim()
    .min(1, "ID lokasi tidak valid."),
  reviewNote: reviewNoteField,
});

export type SubmissionModerationInput = z.input<typeof submissionIdSchema>;
export type PlaceModerationInput = z.input<typeof placeIdSchema>;

export type ApproveSubmissionOutcome =
  | { status: "approved"; placeId: string; alreadyApproved: boolean }
  | { status: "superseded"; placeId: string }
  | { status: "not_found" };

export type RejectSubmissionOutcome =
  | { status: "rejected"; placeId: string; alreadyRejected: boolean }
  | { status: "superseded"; placeId: string }
  | { status: "not_found" };

export type UpdatePlaceStatusOutcome = {
  found: boolean;
  transitioned: boolean;
};

export type ModerationRepo = {
  approveSubmissionAndRecalculate(params: {
    submissionId: string;
  }): Promise<ApproveSubmissionOutcome>;
  rejectSubmissionAndMaybeRecalculate(params: {
    submissionId: string;
    reviewNote?: string | null;
  }): Promise<RejectSubmissionOutcome>;
  updatePlaceStatus(
    placeId: string,
    status: PlaceStatus,
    reviewNote?: string | null
  ): Promise<UpdatePlaceStatusOutcome>;
};

export function createPrismaModerationRepo(db: PrismaClient): ModerationRepo {
  return {
    approveSubmissionAndRecalculate: async ({ submissionId }) =>
      db.$transaction(async (tx): Promise<ApproveSubmissionOutcome> => {
        const initial = await tx.submission.findUnique({
          where: { id: submissionId },
          select: { placeId: true },
        });
        if (!initial) return { status: "not_found" };

        await lockPlaceRow(tx, initial.placeId);

        // Re-read setelah lock: status bisa berubah oleh submit/supersede atau
        // moderator lain di antara validasi awal dan transaksi ini.
        const current = await tx.submission.findUnique({
          where: { id: submissionId },
          select: {
            id: true,
            placeId: true,
            userId: true,
            status: true,
          },
        });
        if (!current) return { status: "not_found" };
        if (current.status === SubmissionStatus.SUPERSEDED) {
          return { status: "superseded", placeId: current.placeId };
        }
        if (current.status === SubmissionStatus.APPROVED) {
          return {
            status: "approved",
            placeId: current.placeId,
            alreadyApproved: true,
          };
        }

        // Pastikan FR-09: tidak ada submission APPROVED lain milik user+place sama
        await tx.submission.updateMany({
          where: {
            userId: current.userId,
            placeId: current.placeId,
            status: SubmissionStatus.APPROVED,
            id: { not: submissionId },
          },
          data: {
            status: SubmissionStatus.SUPERSEDED,
          },
        });

        await tx.submission.update({
          where: { id: submissionId },
          data: { status: SubmissionStatus.APPROVED, reviewNote: null },
        });

        await maybePromoteContributorTrustLevel(tx, current.userId);
        await recalculatePlace(current.placeId, tx);

        return {
          status: "approved",
          placeId: current.placeId,
          alreadyApproved: false,
        };
      }),

    rejectSubmissionAndMaybeRecalculate: async ({ submissionId, reviewNote }) =>
      db.$transaction(async (tx): Promise<RejectSubmissionOutcome> => {
        const initial = await tx.submission.findUnique({
          where: { id: submissionId },
          select: { placeId: true },
        });
        if (!initial) return { status: "not_found" };

        await lockPlaceRow(tx, initial.placeId);

        const current = await tx.submission.findUnique({
          where: { id: submissionId },
          select: { placeId: true, status: true },
        });
        if (!current) return { status: "not_found" };
        if (current.status === SubmissionStatus.SUPERSEDED) {
          return { status: "superseded", placeId: current.placeId };
        }
        if (current.status === SubmissionStatus.REJECTED) {
          return {
            status: "rejected",
            placeId: current.placeId,
            alreadyRejected: true,
          };
        }

        await tx.submission.update({
          where: { id: submissionId },
          data: {
            status: SubmissionStatus.REJECTED,
            reviewNote: reviewNote ?? null,
          },
        });

        if (current.status === SubmissionStatus.APPROVED) {
          await recalculatePlace(current.placeId, tx);
        }

        return {
          status: "rejected",
          placeId: current.placeId,
          alreadyRejected: false,
        };
      }),

    updatePlaceStatus: async (placeId, status, reviewNote) =>
      db.$transaction(async (tx): Promise<UpdatePlaceStatusOutcome> => {
        const updated = await tx.place.updateMany({
          where: { id: placeId, status: { not: status } },
          data: {
            status,
            reviewNote: status === PlaceStatus.REJECTED ? (reviewNote ?? null) : null,
          },
        });
        if (updated.count > 0) {
          if (status === PlaceStatus.APPROVED) {
            const place = await tx.place.findUnique({
              where: { id: placeId },
              select: { createdById: true },
            });
            if (place?.createdById) {
              await maybePromoteContributorTrustLevel(tx, place.createdById);
            }
          }
          return { found: true, transitioned: true };
        }

        const existing = await tx.place.findUnique({
          where: { id: placeId },
          select: { id: true },
        });
        return { found: Boolean(existing), transitioned: false };
      }),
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

  const outcome = await repo.approveSubmissionAndRecalculate({
    submissionId: parsed.data.submissionId,
  });

  if (outcome.status === "not_found") {
    return actionErr("NOT_FOUND", "Kontribusi tidak ditemukan.");
  }
  if (outcome.status === "superseded") {
    return actionErr(
      "CONFLICT",
      "Kontribusi ini sudah digantikan oleh revisi terbaru dan tidak dapat disetujui."
    );
  }

  return actionOk(
    {
      submissionId: parsed.data.submissionId,
      status: "approved",
      placeId: outcome.placeId,
    },
    outcome.alreadyApproved
      ? "Penilaian sudah disetujui sebelumnya."
      : "Penilaian disetujui. Skor diperbarui."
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

  const outcome = await repo.rejectSubmissionAndMaybeRecalculate({
    submissionId: parsed.data.submissionId,
    reviewNote: parsed.data.reviewNote ?? null,
  });

  if (outcome.status === "not_found") {
    return actionErr("NOT_FOUND", "Kontribusi tidak ditemukan.");
  }
  if (outcome.status === "superseded") {
    return actionErr(
      "CONFLICT",
      "Kontribusi yang sudah digantikan tidak perlu ditolak."
    );
  }

  return actionOk(
    {
      submissionId: parsed.data.submissionId,
      status: "rejected",
      placeId: outcome.placeId,
    },
    outcome.alreadyRejected
      ? "Penilaian sudah ditolak sebelumnya."
      : "Penilaian ditolak."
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

  // Place baru yang disetujui tidak diberi skor palsu (tampil "Data belum tersedia")
  const outcome = await repo.updatePlaceStatus(
    parsed.data.placeId,
    PlaceStatus.APPROVED
  );
  if (!outcome.found) {
    return actionErr("NOT_FOUND", "Lokasi tidak ditemukan.");
  }

  return actionOk(
    { placeId: parsed.data.placeId, status: "approved" },
    outcome.transitioned
      ? "Lokasi disetujui dan kini tampil di peta publik."
      : "Lokasi sudah disetujui sebelumnya."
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

  const outcome = await repo.updatePlaceStatus(
    parsed.data.placeId,
    PlaceStatus.REJECTED,
    parsed.data.reviewNote ?? null
  );
  if (!outcome.found) {
    return actionErr("NOT_FOUND", "Lokasi tidak ditemukan.");
  }

  return actionOk(
    { placeId: parsed.data.placeId, status: "rejected" },
    outcome.transitioned
      ? "Pengajuan lokasi ditolak."
      : "Pengajuan lokasi sudah ditolak sebelumnya."
  );
}
