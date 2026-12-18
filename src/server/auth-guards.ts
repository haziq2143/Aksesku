import type { Role } from "@prisma/client";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
};

export type SessionLike = {
  user?: {
    id?: string | null;
    name?: string | null;
    email?: string | null;
    role?: Role | null;
  } | null;
} | null;

export type AuthErrorCode = "UNAUTHORIZED" | "FORBIDDEN";

export class AuthError extends Error {
  readonly code: AuthErrorCode;
  readonly status: 401 | 403;

  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.name = "AuthError";
    this.code = code;
    this.status = code === "UNAUTHORIZED" ? 401 : 403;
  }
}

export function assertAuthenticatedUser(session: SessionLike): SessionUser {
  const user = session?.user;
  if (!user || !user.id || !user.email || !user.role) {
    throw new AuthError(
      "UNAUTHORIZED",
      "Silakan masuk terlebih dahulu untuk melakukan aksi ini."
    );
  }

  return {
    id: user.id,
    name: user.name ?? "",
    email: user.email,
    role: user.role,
  };
}

export function assertAuthorizedRole(
  session: SessionLike,
  requiredRole: Role
): SessionUser {
  const user = assertAuthenticatedUser(session);

  if (requiredRole === "ADMIN" && user.role !== "ADMIN") {
    throw new AuthError("FORBIDDEN", "Halaman atau aksi ini hanya untuk admin.");
  }

  if (
    requiredRole === "CONTRIBUTOR" &&
    user.role !== "CONTRIBUTOR" &&
    user.role !== "ADMIN"
  ) {
    throw new AuthError(
      "FORBIDDEN",
      "Anda tidak memiliki izin untuk melakukan aksi ini."
    );
  }

  return user;
}
