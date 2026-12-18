"use server";

import { prisma } from "@/lib/prisma";
import { actionErr, type ActionResult } from "@/server/action-result";
import {
  createPrismaSubmissionRepos,
  registerUserService,
} from "@/server/submissions/service";
import type { RegisterUserInput } from "@/server/submissions/schemas";

export async function registerUser(
  input: RegisterUserInput
): Promise<ActionResult<{ userId: string }>> {
  try {
    const { registerRepo } = createPrismaSubmissionRepos(prisma);
    return await registerUserService(input, registerRepo);
  } catch (error) {
    console.error("registerUser action error:", error);
    return actionErr(
      "INTERNAL_ERROR",
      "Terjadi kesalahan saat membuat akun. Silakan coba lagi."
    );
  }
}
