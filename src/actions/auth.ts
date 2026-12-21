"use server";

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { actionErr, type ActionResult } from "@/server/action-result";
import {
  createPrismaSubmissionRepos,
  registerUserService,
} from "@/server/submissions/service";
import type { RegisterUserInput } from "@/server/submissions/schemas";

function isPrismaUniqueConflict(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === "P2002";
  }
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002" &&
    "clientVersion" in error
  );
}

export async function registerUser(
  input: RegisterUserInput
): Promise<ActionResult<{ userId: string }>> {
  try {
    const { registerRepo } = createPrismaSubmissionRepos(prisma);
    return await registerUserService(input, registerRepo);
  } catch (error) {
    if (isPrismaUniqueConflict(error)) {
      return actionErr("CONFLICT", "Email ini sudah terdaftar. Silakan masuk.", {
        email: ["Email ini sudah terdaftar."],
      });
    }
    console.error("registerUser action error:", error);
    return actionErr(
      "INTERNAL_ERROR",
      "Terjadi kesalahan saat membuat akun. Silakan coba lagi."
    );
  }
}
