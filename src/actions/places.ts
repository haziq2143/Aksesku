"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { actionErr, type ActionResult } from "@/server/action-result";
import { AuthError, requireUser } from "@/server/auth";
import {
  createPrismaSubmissionRepos,
  proposePlaceService,
} from "@/server/submissions/service";
import type { ProposePlaceInput } from "@/server/submissions/schemas";

export async function proposePlace(
  input: ProposePlaceInput
): Promise<ActionResult<{ placeId: string; status: "pending" }>> {
  try {
    const user = await requireUser();
    const { placeRepo } = createPrismaSubmissionRepos(prisma);
    const result = await proposePlaceService(user, input, placeRepo);

    if (result.ok) {
      revalidatePath("/me/submissions");
    }

    return result;
  } catch (error) {
    if (error instanceof AuthError) {
      return actionErr(error.code, error.message);
    }
    console.error("proposePlace action error:", error);
    return actionErr(
      "INTERNAL_ERROR",
      "Gagal mengirim pengajuan lokasi. Silakan coba lagi."
    );
  }
}
