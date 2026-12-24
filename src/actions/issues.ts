"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { actionErr, type ActionResult } from "@/server/action-result";
import { AuthError, requireRole, requireUser } from "@/server/auth";
import type {
  CreateIssueReportInput,
  IssueModerationInput,
} from "@/server/issues/schemas";
import {
  approveIssueReportService,
  createIssueReportService,
  createPrismaIssueReportRepo,
  rejectIssueReportService,
  resolveIssueReportService,
} from "@/server/issues/service";

export async function createIssueReport(
  input: CreateIssueReportInput
): Promise<ActionResult<{ issueId: string; status: "pending"; placeId: string }>> {
  try {
    const user = await requireUser();
    const repo = createPrismaIssueReportRepo(prisma);
    const result = await createIssueReportService(user, input, repo);

    if (result.ok) {
      revalidatePath(`/places/${result.data.placeId}`);
      revalidatePath("/me/submissions");
      revalidatePath("/admin");
    }

    return result;
  } catch (error) {
    if (error instanceof AuthError) {
      return actionErr(error.code, error.message);
    }
    console.error("createIssueReport action error:", error);
    return actionErr(
      "INTERNAL_ERROR",
      "Gagal mengirim laporan hambatan. Silakan coba lagi."
    );
  }
}

export async function approveIssueReport(
  input: IssueModerationInput
): Promise<
  ActionResult<{
    issueId: string;
    status: "approved";
    placeId: string;
    expiresAt: string | null;
  }>
> {
  try {
    const admin = await requireRole("ADMIN");
    const repo = createPrismaIssueReportRepo(prisma);
    const result = await approveIssueReportService(admin, input, repo);

    if (result.ok) {
      revalidatePath("/admin");
      revalidatePath("/map");
      revalidatePath("/route");
      revalidatePath("/me/submissions");
      revalidatePath(`/places/${result.data.placeId}`);
    }

    return result;
  } catch (error) {
    if (error instanceof AuthError) {
      return actionErr(error.code, error.message);
    }
    console.error("approveIssueReport action error:", error);
    return actionErr(
      "INTERNAL_ERROR",
      "Gagal menyetujui laporan hambatan. Silakan coba lagi."
    );
  }
}

export async function rejectIssueReport(
  input: IssueModerationInput
): Promise<ActionResult<{ issueId: string; status: "rejected"; placeId: string }>> {
  try {
    const admin = await requireRole("ADMIN");
    const repo = createPrismaIssueReportRepo(prisma);
    const result = await rejectIssueReportService(admin, input, repo);

    if (result.ok) {
      revalidatePath("/admin");
      revalidatePath("/me/submissions");
      revalidatePath(`/places/${result.data.placeId}`);
    }

    return result;
  } catch (error) {
    if (error instanceof AuthError) {
      return actionErr(error.code, error.message);
    }
    console.error("rejectIssueReport action error:", error);
    return actionErr(
      "INTERNAL_ERROR",
      "Gagal menolak laporan hambatan. Silakan coba lagi."
    );
  }
}

export async function resolveIssueReport(
  input: IssueModerationInput
): Promise<ActionResult<{ issueId: string; status: "resolved"; placeId: string }>> {
  try {
    const admin = await requireRole("ADMIN");
    const repo = createPrismaIssueReportRepo(prisma);
    const result = await resolveIssueReportService(admin, input, repo);

    if (result.ok) {
      revalidatePath("/admin");
      revalidatePath("/map");
      revalidatePath("/route");
      revalidatePath("/me/submissions");
      revalidatePath(`/places/${result.data.placeId}`);
    }

    return result;
  } catch (error) {
    if (error instanceof AuthError) {
      return actionErr(error.code, error.message);
    }
    console.error("resolveIssueReport action error:", error);
    return actionErr(
      "INTERNAL_ERROR",
      "Gagal menandai hambatan selesai. Silakan coba lagi."
    );
  }
}
