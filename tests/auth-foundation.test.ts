import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/password";
import {
  AuthError,
  assertAuthenticatedUser,
  assertAuthorizedRole,
  type SessionLike,
} from "@/server/auth-guards";

function makeSession(role: "CONTRIBUTOR" | "ADMIN"): SessionLike {
  return {
    user: {
      id: "cm4testuser001",
      name: role === "ADMIN" ? "Admin Uji" : "Kontributor Uji",
      email: role === "ADMIN" ? "admin@example.test" : "user@example.test",
      role,
    },
  };
}

describe("Password hashing (bcryptjs)", () => {
  it("hashes password securely and verifies matching plain text", async () => {
    const plain = "AksesKu-Test-2026!";
    const hashed = await hashPassword(plain);

    expect(hashed).not.toBe(plain);
    expect(hashed.startsWith("$2")).toBe(true);
    expect(await verifyPassword(plain, hashed)).toBe(true);
    expect(await verifyPassword("salah-password", hashed)).toBe(false);
  });
});

describe("Authorization guards (requireUser / requireRole)", () => {
  it("rejects guest (null session) with UNAUTHORIZED (401)", () => {
    expect(() => assertAuthenticatedUser(null)).toThrowError(AuthError);
    try {
      assertAuthenticatedUser(null);
    } catch (error) {
      expect(error).toBeInstanceOf(AuthError);
      expect((error as AuthError).code).toBe("UNAUTHORIZED");
      expect((error as AuthError).status).toBe(401);
    }
  });

  it("allows CONTRIBUTOR for authenticated user and CONTRIBUTOR role", () => {
    const session = makeSession("CONTRIBUTOR");
    const user = assertAuthenticatedUser(session);
    expect(user.role).toBe("CONTRIBUTOR");
    expect(assertAuthorizedRole(session, "CONTRIBUTOR").id).toBe(
      "cm4testuser001"
    );
  });

  it("rejects CONTRIBUTOR when ADMIN role is required with FORBIDDEN (403)", () => {
    const session = makeSession("CONTRIBUTOR");
    try {
      assertAuthorizedRole(session, "ADMIN");
      expect.unreachable("Should have thrown AuthError");
    } catch (error) {
      expect(error).toBeInstanceOf(AuthError);
      expect((error as AuthError).code).toBe("FORBIDDEN");
      expect((error as AuthError).status).toBe(403);
    }
  });

  it("allows ADMIN for both ADMIN and CONTRIBUTOR role checks", () => {
    const session = makeSession("ADMIN");
    expect(assertAuthorizedRole(session, "ADMIN").role).toBe("ADMIN");
    expect(assertAuthorizedRole(session, "CONTRIBUTOR").role).toBe("ADMIN");
  });
});
