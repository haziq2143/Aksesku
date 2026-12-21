import type { NextAuthConfig } from "next-auth";
import type { Role } from "@prisma/client";

/**
 * Konfigurasi Auth.js yang aman dijalankan di Edge Runtime (middleware).
 * Tidak mengimpor Prisma atau library Node-only (seperti bcryptjs).
 */
export const authConfig = {
  // Produksi berjalan di Vercel/reverse proxy yang menetapkan Host. Auth.js v5
  // tidak otomatis memercayai Host saat `next start` produksi di luar Vercel;
  // tanpa ini login lokal gagal `UntrustedHost` bila AUTH_TRUST_HOST/AUTH_URL kosong.
  // Callback URL tetap relatif/tervalidasi oleh aplikasi.
  trustHost: true,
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
