"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { actionErr, type ActionResult } from "@/server/action-result";
import { AuthError, requireRole } from "@/server/auth";
import {
  approvePlaceService,
  approveSubmissionService,
  createPrismaModerationRepo,
  rejectPlaceService,
  rejectSubmissionService,
  type PlaceModerationInput,
  type SubmissionModerationInput,
} from "@/server/moderation/service";

export async function approveSubmission(
  input: SubmissionModerationInput
): Promise<
  ActionResult<{
    submissionId: string;
    status: "approved";
    placeId: string;
  }>
> {
  try {
    const admin = await requireRole("ADMIN");
    const repo = createPrismaModerationRepo(prisma);
    const result = await approveSubmissionService(admin, input, repo);

    if (result.ok) {
      revalidatePath("/admin");
      revalidatePath("/map");
      revalidatePath("/me/submissions");
      revalidatePath(`/places/${result.data.placeId}`);
    }

    return result;
  } catch (error) {
    if (error instanceof AuthError) {
      return actionErr(error.code, error.message);
    }
    console.error("approveSubmission action error:", error);
    return actionErr(
      "INTERNAL_ERROR",
      "Gagal menyetujui penilaian. Silakan coba lagi."
    );
  }
}

export async function rejectSubmission(
  input: SubmissionModerationInput
): Promise<
  ActionResult<{
    submissionId: string;
    status: "rejected";
    placeId: string;
  }>
> {
  try {
    const admin = await requireRole("ADMIN");
    const repo = createPrismaModerationRepo(prisma);
    const result = await rejectSubmissionService(admin, input, repo);

    if (result.ok) {
      revalidatePath("/admin");
      revalidatePath("/map");
      revalidatePath("/me/submissions");
      revalidatePath(`/places/${result.data.placeId}`);
    }

    return result;
  } catch (error) {
    if (error instanceof AuthError) {
      return actionErr(error.code, error.message);
    }
    console.error("rejectSubmission action error:", error);
    return actionErr(
      "INTERNAL_ERROR",
      "Gagal menolak penilaian. Silakan coba lagi."
    );
  }
}

export async function approvePlace(
  input: PlaceModerationInput
): Promise<ActionResult<{ placeId: string; status: "approved" }>> {
  try {
    const admin = await requireRole("ADMIN");
    const repo = createPrismaModerationRepo(prisma);
    const result = await approvePlaceService(admin, input, repo);

    if (result.ok) {
      revalidatePath("/admin");
      revalidatePath("/map");
      revalidatePath("/me/submissions");
      revalidatePath(`/places/${result.data.placeId}`);
    }

    return result;
  } catch (error) {
    if (error instanceof AuthError) {
      return actionErr(error.code, error.message);
    }
    console.error("approvePlace action error:", error);
    return actionErr(
      "INTERNAL_ERROR",
      "Gagal menyetujui lokasi. Silakan coba lagi."
    );
  }
}

export async function rejectPlace(
  input: PlaceModerationInput
): Promise<ActionResult<{ placeId: string; status: "rejected" }>> {
  try {
    const admin = await requireRole("ADMIN");
    const repo = createPrismaModerationRepo(prisma);
    const result = await rejectPlaceService(admin, input, repo);

    if (result.ok) {
      revalidatePath("/admin");
      revalidatePath("/map");
      revalidatePath("/me/submissions");
      revalidatePath(`/places/${result.data.placeId}`);
    }

    return result;
  } catch (error) {
    if (error instanceof AuthError) {
      return actionErr(error.code, error.message);
    }
    console.error("rejectPlace action error:", error);
    return actionErr(
      "INTERNAL_ERROR",
      "Gagal menolak lokasi. Silakan coba lagi."
    );
  }
}
