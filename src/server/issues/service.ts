import {
  IssueCategory,
  IssueSeverity,
  IssueStatus,
  PlaceStatus,
  type PrismaClient,
} from "@prisma/client";
import {
  actionErr,
  actionOk,
  toFieldErrors,
  type ActionResult,
} from "@/server/action-result";
import type { SessionUser } from "@/server/auth-guards";
import {
  getIssueReportWindowStart,
  isIssueReportRateLimited,
} from "@/server/submissions/rate-limit";
import { maybePromoteContributorTrustLevel } from "@/server/moderation/trust";
import { createIssueReportSchema, issueIdSchema } from "./schemas";

export type IssueReportRepo = {
  findApprovedPlace(placeId: string): Promise<{ id: string } | null>;
  countRecentIssuesByUser(userId: string, since: Date): Promise<number>;
  createIssueReport(params: {
    placeId: string;
    userId: string;
    category: IssueCategory;
    severity: IssueSeverity;
    title: string;
    description: string;
    isTemporary: boolean;
    durationHours: number | null;
    photoDataUrl?: string | null;
  }): Promise<{ id: string }>;
  findIssueById(issueId: string): Promise<{
    id: string;
    placeId: string;
    status: IssueStatus;
    isTemporary: boolean;
    durationHours: number | null;
  } | null>;
  updateIssueStatus(params: {
    issueId: string;
    status: IssueStatus;
    reviewedById: string;
    expiresAt?: Date | null;
    resolvedAt?: Date | null;
    reviewNote?: string | null;
  }): Promise<void>;
};

export function createPrismaIssueReportRepo(db: PrismaClient): IssueReportRepo {
  return {
    findApprovedPlace: (placeId) =>
      db.place.findFirst({
        where: { id: placeId, status: PlaceStatus.APPROVED },
        select: { id: true },
      }),

    countRecentIssuesByUser: (userId, since) =>
      db.issueReport.count({
        where: {
          userId,
          createdAt: { gte: since },
        },
      }),

    createIssueReport: ({
      placeId,
      userId,
      category,
      severity,
      title,
      description,
      isTemporary,
      durationHours,
      photoDataUrl,
    }) =>
      db.issueReport.create({
        data: {
          placeId,
          userId,
          category,
          severity,
          title,
          description,
          isTemporary,
          durationHours,
          photoDataUrl: photoDataUrl ?? null,
          status: IssueStatus.PENDING,
        },
        select: { id: true },
      }),

    findIssueById: (issueId) =>
      db.issueReport.findUnique({
        where: { id: issueId },
        select: {
          id: true,
          placeId: true,
          status: true,
          isTemporary: true,
          durationHours: true,
        },
      }),

    updateIssueStatus: async ({
      issueId,
      status,
      reviewedById,
      expiresAt,
      resolvedAt,
      reviewNote,
    }) => {
      await db.$transaction(async (tx) => {
        const updated = await tx.issueReport.update({
          where: { id: issueId },
          data: {
            status,
            reviewedById,
            ...(expiresAt !== undefined ? { expiresAt } : {}),
            ...(resolvedAt !== undefined ? { resolvedAt } : {}),
            ...(reviewNote !== undefined ? { reviewNote } : {}),
          },
          select: { userId: true },
        });
        if (status === IssueStatus.APPROVED) {
          await maybePromoteContributorTrustLevel(tx, updated.userId);
        }
      });
    },
  };
}

function checkAdmin(user: SessionUser | null): ActionResult<never> | null {
  if (!user) {
    return actionErr(
      "UNAUTHORIZED",
      "Silakan masuk sebagai admin untuk memoderasi laporan hambatan."
    );
  }
  if (user.role !== "ADMIN") {
    return actionErr(
      "FORBIDDEN",
      "Moderasi laporan hambatan hanya dapat dilakukan oleh admin."
    );
  }
  return null;
}

export async function createIssueReportService(
  user: SessionUser | null,
  rawInput: unknown,
  repo: IssueReportRepo,
  now: Date = new Date()
): Promise<ActionResult<{ issueId: string; status: "pending"; placeId: string }>> {
  if (!user) {
    return actionErr(
      "UNAUTHORIZED",
      "Silakan masuk terlebih dahulu untuk melaporkan hambatan."
    );
  }
  if (user.role !== "CONTRIBUTOR" && user.role !== "ADMIN") {
    return actionErr(
      "FORBIDDEN",
      "Peran akun tidak diizinkan mengirim laporan hambatan."
    );
  }

  const parsed = createIssueReportSchema.safeParse(rawInput);
  if (!parsed.success) {
    return actionErr(
      "VALIDATION_ERROR",
      "Periksa kembali rincian laporan hambatan.",
      toFieldErrors(parsed.error)
    );
  }

  const place = await repo.findApprovedPlace(parsed.data.placeId);
  if (!place) {
    return actionErr(
      "NOT_FOUND",
      "Fasilitas publik tidak ditemukan atau belum disetujui."
    );
  }

  const recentCount = await repo.countRecentIssuesByUser(
    user.id,
    getIssueReportWindowStart(now)
  );
  if (isIssueReportRateLimited(recentCount)) {
    return actionErr(
      "RATE_LIMITED",
      "Batas pengiriman 10 laporan hambatan dalam 24 jam telah tercapai. Coba lagi nanti."
    );
  }

  const created = await repo.createIssueReport({
    placeId: place.id,
    userId: user.id,
    category: parsed.data.category as IssueCategory,
    severity: parsed.data.severity as IssueSeverity,
    title: parsed.data.title,
    description: parsed.data.description,
    isTemporary: parsed.data.isTemporary,
    durationHours: parsed.data.isTemporary ? parsed.data.durationHours : null,
    photoDataUrl: parsed.data.photoDataUrl ?? null,
  });

  return actionOk(
    {
      issueId: created.id,
      status: "pending",
      placeId: place.id,
    },
    "Laporan hambatan diterima dan menunggu verifikasi admin."
  );
}

export async function approveIssueReportService(
  user: SessionUser | null,
  rawInput: unknown,
  repo: IssueReportRepo,
  now: Date = new Date()
): Promise<
  ActionResult<{
    issueId: string;
    status: "approved";
    placeId: string;
    expiresAt: string | null;
  }>
> {
  const authError = checkAdmin(user);
  if (authError || !user) return authError!;

  const parsed = issueIdSchema.safeParse(rawInput);
  if (!parsed.success) {
    return actionErr(
      "VALIDATION_ERROR",
      "ID laporan hambatan tidak valid.",
      toFieldErrors(parsed.error)
    );
  }

  const issue = await repo.findIssueById(parsed.data.issueId);
  if (!issue) {
    return actionErr("NOT_FOUND", "Laporan hambatan tidak ditemukan.");
  }

  if (issue.status === IssueStatus.RESOLVED) {
    return actionErr("CONFLICT", "Laporan hambatan ini sudah ditandai selesai.");
  }

  const durationHours = issue.isTemporary ? (issue.durationHours ?? 48) : null;
  const expiresAtDate =
    durationHours !== null
      ? new Date(now.getTime() + durationHours * 60 * 60 * 1000)
      : null;

  if (issue.status === IssueStatus.APPROVED) {
    return actionOk(
      {
        issueId: issue.id,
        status: "approved",
        placeId: issue.placeId,
        expiresAt: expiresAtDate ? expiresAtDate.toISOString() : null,
      },
      "Laporan hambatan sudah aktif sebelumnya."
    );
  }

  await repo.updateIssueStatus({
    issueId: issue.id,
    status: IssueStatus.APPROVED,
    reviewedById: user.id,
    expiresAt: expiresAtDate,
    resolvedAt: null,
    reviewNote: null,
  });

  return actionOk(
    {
      issueId: issue.id,
      status: "approved",
      placeId: issue.placeId,
      expiresAt: expiresAtDate ? expiresAtDate.toISOString() : null,
    },
    durationHours
      ? `Peringatan hambatan disetujui dan aktif selama ${durationHours} jam (menyesuaikan skor secara real-time).`
      : "Laporan hambatan disetujui dan kini tampil sebagai peringatan publik."
  );
}

export async function rejectIssueReportService(
  user: SessionUser | null,
  rawInput: unknown,
  repo: IssueReportRepo
): Promise<ActionResult<{ issueId: string; status: "rejected"; placeId: string }>> {
  const authError = checkAdmin(user);
  if (authError || !user) return authError!;

  const parsed = issueIdSchema.safeParse(rawInput);
  if (!parsed.success) {
    return actionErr(
      "VALIDATION_ERROR",
      "ID laporan hambatan tidak valid.",
      toFieldErrors(parsed.error)
    );
  }

  const issue = await repo.findIssueById(parsed.data.issueId);
  if (!issue) {
    return actionErr("NOT_FOUND", "Laporan hambatan tidak ditemukan.");
  }

  if (issue.status === IssueStatus.RESOLVED) {
    return actionErr(
      "CONFLICT",
      "Laporan hambatan yang sudah selesai tidak dapat ditolak."
    );
  }

  if (issue.status === IssueStatus.REJECTED) {
    return actionOk(
      { issueId: issue.id, status: "rejected", placeId: issue.placeId },
      "Laporan hambatan sudah ditolak sebelumnya."
    );
  }

  await repo.updateIssueStatus({
    issueId: issue.id,
    status: IssueStatus.REJECTED,
    reviewedById: user.id,
    reviewNote: parsed.data.reviewNote ?? null,
  });

  return actionOk(
    { issueId: issue.id, status: "rejected", placeId: issue.placeId },
    "Laporan hambatan ditolak."
  );
}

export async function resolveIssueReportService(
  user: SessionUser | null,
  rawInput: unknown,
  repo: IssueReportRepo,
  now: Date = new Date()
): Promise<ActionResult<{ issueId: string; status: "resolved"; placeId: string }>> {
  const authError = checkAdmin(user);
  if (authError || !user) return authError!;

  const parsed = issueIdSchema.safeParse(rawInput);
  if (!parsed.success) {
    return actionErr(
      "VALIDATION_ERROR",
      "ID laporan hambatan tidak valid.",
      toFieldErrors(parsed.error)
    );
  }

  const issue = await repo.findIssueById(parsed.data.issueId);
  if (!issue) {
    return actionErr("NOT_FOUND", "Laporan hambatan tidak ditemukan.");
  }

  if (issue.status === IssueStatus.RESOLVED) {
    return actionOk(
      { issueId: issue.id, status: "resolved", placeId: issue.placeId },
      "Laporan hambatan sudah ditandai selesai sebelumnya."
    );
  }

  if (issue.status !== IssueStatus.APPROVED) {
    return actionErr(
      "CONFLICT",
      "Hanya laporan hambatan aktif yang dapat ditandai sudah diperbaiki."
    );
  }

  await repo.updateIssueStatus({
    issueId: issue.id,
    status: IssueStatus.RESOLVED,
    reviewedById: user.id,
    resolvedAt: now,
  });

  return actionOk(
    { issueId: issue.id, status: "resolved", placeId: issue.placeId },
    "Hambatan ditandai sudah diperbaiki dan skor kembali normal."
  );
}
