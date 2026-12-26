import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "./auth.config";

const { auth } = NextAuth(authConfig);

/**
 * Proxy lapis pertama untuk membatasi akses route terlindungi (pengganti
 * middleware.ts pada Next.js 16). Catatan wajib (docs/CONTEXT.md): proxy TIDAK
 * menggantikan pemeriksaan requireUser() / requireRole("ADMIN") di setiap
 * Server Action & API.
 */
export default auth((req) => {
  const { pathname, search } = req.nextUrl;
  const user = req.auth?.user;

  const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/");
  const isProtectedContributorPath =
    pathname === "/places/new" ||
    pathname.startsWith("/me/") ||
    pathname === "/me" ||
    /^\/places\/[^/]+\/contribute(\/|$)/.test(pathname);

  if (isAdminPath && !user) {
    const loginUrl = new URL("/login", req.nextUrl.origin);
    loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (isProtectedContributorPath && !user) {
    const loginUrl = new URL("/login", req.nextUrl.origin);
    loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/me",
    "/me/:path*",
    "/places/new",
    "/places/:id/contribute",
  ],
};
