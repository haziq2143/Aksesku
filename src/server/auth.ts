import type { Role } from "@prisma/client";
import { auth } from "@/auth";
import {
  AuthError,
  assertAuthenticatedUser,
  assertAuthorizedRole,
  type AuthErrorCode,
  type SessionLike,
  type SessionUser,
} from "./auth-guards";

export {
  AuthError,
  assertAuthenticatedUser,
  assertAuthorizedRole,
  type AuthErrorCode,
  type SessionLike,
  type SessionUser,
};

/**
 * Mengembalikan user login saat ini atau null untuk pengunjung (tamu).
 */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const session = await auth();
  const user = session?.user;
  if (!user || !user.id || !user.email || !user.role) {
    return null;
  }

  return {
    id: user.id,
    name: user.name ?? "",
    email: user.email,
    role: user.role,
  };
}

/**
 * Wajib dipanggil di setiap Server Action / Route Handler yang membutuhkan login.
 * Melempar AuthError("UNAUTHORIZED") bila pengunjung belum login.
 */
export async function requireUser(): Promise<SessionUser> {
  const session = await auth();
  return assertAuthenticatedUser(session);
}

/**
 * Wajib dipanggil di setiap Server Action / Route Handler yang dibatasi role
 * (mis. requireRole("ADMIN")). Middleware tidak menggantikan pemeriksaan ini.
 */
export async function requireRole(role: Role): Promise<SessionUser> {
  const session = await auth();
  return assertAuthorizedRole(session, role);
}
