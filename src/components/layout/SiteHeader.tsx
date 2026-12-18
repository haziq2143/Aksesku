"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { VoiceToggleButton } from "@/components/a11y/VoiceToggleButton";

export type HeaderUser = {
  id: string;
  name: string;
  role: "CONTRIBUTOR" | "ADMIN";
} | null;

type SiteHeaderProps = {
  user: HeaderUser;
};

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-10 w-10 items-center justify-center rounded-[13px] bg-primary text-white shadow-[0_8px_18px_rgba(24,92,70,.18)]"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path
          d="M12 2.5C7.6 2.5 4 6.1 4 10.5c0 5.3 6.3 10.1 7.4 10.9a1 1 0 0 0 1.2 0c1.1-.8 7.4-5.6 7.4-10.9 0-4.4-3.6-8-8-8Z"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          d="M8.5 11.2l2.3 2.3 4.7-4.7"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export function SiteHeader({ user }: SiteHeaderProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  if (pathname === "/" || pathname === "/login" || pathname === "/register") {
    return null;
  }

  const navItems = [
    { href: "/", label: "Beranda" },
    { href: "/map", label: "Peta" },
    { href: "/places/new", label: "Tambah lokasi" },
    ...(user ? [{ href: "/me/submissions", label: "Kontribusi saya" }] : []),
    ...(user?.role === "ADMIN" ? [{ href: "/admin", label: "Moderasi" }] : []),
  ];

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const initials = user?.name
    ? user.name
        .split(" ")
        .slice(0, 2)
        .map((s) => s[0])
        .join("")
        .toUpperCase()
    : "U";

  const isMapPage = pathname === "/map";

  return (
    <header
      className={`sticky top-0 z-50 border-b border-line/90 bg-surface/95 backdrop-blur-xl ${
        isMapPage ? "lg:hidden" : ""
      }`}
    >
      <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-8 lg:px-10">
        {/* Brand + tagline singkat */}
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2.5 rounded-control pr-1 no-underline"
          >
            <BrandMark />
            <span className="flex flex-col leading-none">
              <span className="font-display text-xl font-bold tracking-tight text-ink">
                AksesKu
              </span>
              <span className="hidden text-[12px] font-normal text-ink-muted sm:inline">
                Indonesia dapat diakses
              </span>
            </span>
          </Link>

          {/* Navigasi desktop */}
          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-1 md:flex"
          >
            {navItems.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center rounded-control px-3.5 text-[15px] font-bold transition-colors ${
                    active
                      ? "bg-primary-tint text-primary"
                      : "text-ink hover:bg-canvas"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Aksi akun + tombol Mode Suara + tombol menu ponsel */}
        <div className="flex items-center gap-2">
          <VoiceToggleButton compact />
          {user ? (
            <div className="hidden items-center gap-2.5 md:flex">
              <div className="flex items-center gap-2 rounded-pill border border-line bg-canvas py-1 pl-1.5 pr-3">
                <span
                  aria-hidden="true"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-pill bg-primary text-xs font-bold text-white"
                >
                  {initials}
                </span>
                <span className="max-w-[130px] truncate text-sm font-bold text-ink">
                  {user.name || "Kontributor"}
                </span>
              </div>
              <Link
                href="/api/auth/signout"
                className="inline-flex min-h-11 items-center rounded-control border border-line-strong bg-surface px-3.5 text-sm font-bold text-ink hover:border-primary hover:bg-primary-tint hover:text-primary"
              >
                Keluar
              </Link>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/register"
                className="hidden min-h-11 items-center rounded-control px-3.5 text-[15px] font-bold text-ink hover:bg-canvas sm:inline-flex"
              >
                Daftar
              </Link>
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center rounded-control bg-primary px-4 text-[15px] font-bold text-white hover:bg-primary-hover"
              >
                Masuk
              </Link>
            </div>
          )}

          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-control border border-line-strong bg-surface text-ink hover:bg-canvas md:hidden"
          >
            {menuOpen ? (
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path
                  d="M4.5 4.5l11 11M15.5 4.5l-11 11"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path
                  d="M3 5.5h14M3 10h14M3 14.5h14"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Menu ponsel */}
      {menuOpen && (
        <nav
          id="mobile-nav"
          aria-label="Navigasi utama ponsel"
          className="border-t border-line bg-surface px-4 py-3 shadow-float md:hidden"
        >
          <ul className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMenuOpen(false)}
                    className={`flex min-h-12 items-center rounded-control px-3.5 text-base font-bold ${
                      active
                        ? "border-l-4 border-primary bg-primary-tint text-primary"
                        : "text-ink hover:bg-canvas"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
            {!user ? (
              <li className="mt-2 border-t border-line pt-2">
                <Link
                  href="/register"
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-12 items-center rounded-control border border-primary px-3.5 text-base font-bold text-primary"
                >
                  Daftar akun kontributor
                </Link>
              </li>
            ) : (
              <li className="mt-2 border-t border-line pt-2">
                <Link
                  href="/api/auth/signout"
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-12 items-center rounded-control border border-line-strong px-3.5 text-base font-bold text-ink"
                >
                  Keluar ({user.name || "Pengguna"})
                </Link>
              </li>
            )}
          </ul>
        </nav>
      )}
    </header>
  );
}
