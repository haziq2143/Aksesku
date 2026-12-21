"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { actionErr, type ActionResult } from "@/server/action-result";
import { AuthError, requireUser } from "@/server/auth";
import {
  createPrismaSubmissionRepos,
  submitChecklistService,
} from "@/server/submissions/service";
import type { SubmitChecklistInput } from "@/server/submissions/schemas";

export async function submitChecklist(
  input: SubmitChecklistInput
): Promise<
  ActionResult<{
    submissionId: string;
    status: "pending";
    supersededCount: number;
  }>
> {
  try {
    const user = await requireUser();
    const { checklistRepo } = createPrismaSubmissionRepos(prisma);
    const result = await submitChecklistService(user, input, checklistRepo);

    if (result.ok) {
      revalidatePath("/me/submissions");
      revalidatePath("/admin");
      revalidatePath("/map");
      revalidatePath(`/places/${input.placeId}`);
    }

    return result;
  } catch (error) {
    if (error instanceof AuthError) {
      return actionErr(error.code, error.message);
    }
    console.error("submitChecklist action error:", error);
    return actionErr(
      "INTERNAL_ERROR",
      "Gagal mengirim penilaian. Silakan coba lagi."
    );
  }
}
