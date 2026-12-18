import type { NextAuthConfig } from "next-auth";
import type { Role } from "@prisma/client";

/**
 * Konfigurasi Auth.js yang aman dijalankan di Edge Runtime (middleware).
 * Tidak mengimpor Prisma atau library Node-only (seperti bcryptjs).
 */
export const authConfig = {
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
  },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.role = user.role;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        if (token.sub) {
          session.user.id = token.sub;
        }
        if (token.role) {
          session.user.role = token.role as Role;
        }
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
