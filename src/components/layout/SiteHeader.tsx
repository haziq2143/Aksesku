"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AksesKuLogo } from "@/components/brand/AksesKuLogo";
import { VoiceToggleButton } from "@/components/a11y/VoiceToggleButton";
import { SignOutButton } from "@/components/auth/SignOutButton";

export type HeaderUser = {
  id: string;
  name: string;
  role: "CONTRIBUTOR" | "ADMIN";
} | null;

type SiteHeaderProps = {
  user: HeaderUser;
};

export function SiteHeader({ user }: SiteHeaderProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  if (pathname === "/login" || pathname === "/register") {
    return null;
  }

  const navItems = [
    { href: "/", label: "Beranda" },
    { href: "/map", label: "Peta" },
    { href: "/route", label: "Rencana rute" },
    { href: "/scanner", label: "Pemindai AR" },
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
      className={`sticky top-0 z-50 h-[var(--header-height-mobile)] border-b border-line bg-surface lg:h-[var(--header-height-desktop)] ${
        isMapPage ? "lg:hidden" : ""
      }`}
    >
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand + tagline singkat */}
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-control pr-1 no-underline"
          >
            <AksesKuLogo size={36} />
            <span className="flex flex-col whitespace-nowrap leading-none">
              <span className="font-display text-lg font-bold tracking-tight text-ink">
                AksesKu
              </span>
              <span className="hidden text-xs font-normal text-ink-muted sm:inline">
                Indonesia dapat diakses
              </span>
            </span>
          </Link>

          {/* Navigasi desktop */}
          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-1 xl:flex"
          >
            {navItems.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-control px-3 text-sm font-bold transition-colors ${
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

        {/* Aksi akun + tombol suara + tombol menu ponsel */}
        <div className="flex items-center gap-2">
          <VoiceToggleButton compact />
          {user ? (
            <div className="hidden items-center gap-2 xl:flex">
              <div
                title={user.name || "Kontributor"}
                className="flex items-center gap-2 rounded-card border border-line bg-canvas py-1 pl-1.5 pr-3"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-control bg-primary text-xs font-bold text-white"
                >
                  {initials}
                </span>
                <span className="hidden max-w-[130px] truncate text-sm font-bold text-ink min-[1440px]:inline">
                  {user.name || "Kontributor"}
                </span>
                <span className="sr-only min-[1440px]:hidden">
                  {user.name || "Kontributor"}
                </span>
              </div>
              <SignOutButton
                userName={user.name}
                className="inline-flex min-h-11 items-center whitespace-nowrap rounded-control border border-line-strong bg-surface px-3.5 text-sm font-bold text-ink hover:border-primary hover:bg-primary-tint hover:text-primary"
              >
                Keluar
              </SignOutButton>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center rounded-control bg-primary px-4 text-sm font-bold text-white hover:bg-primary-hover"
              >
                Masuk
              </Link>
              <Link
                href="/register"
                className="hidden min-h-11 items-center rounded-control border border-primary bg-surface px-3.5 text-sm font-bold text-primary hover:bg-primary-tint sm:inline-flex"
              >
                Daftar
              </Link>
            </div>
          )}

          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-control border border-line-strong bg-surface text-ink hover:bg-canvas xl:hidden"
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
          className="border-t border-line bg-surface px-4 py-3 shadow-float xl:hidden"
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
              <>
                <li className="mt-2 border-t border-line pt-2">
                  <Link
                    href="/register"
                    onClick={() => setMenuOpen(false)}
                    className="flex min-h-12 items-center rounded-control border border-primary px-3.5 text-base font-bold text-primary hover:bg-primary-tint"
                  >
                    Daftar
                  </Link>
                </li>
              </>
            ) : (
              <>
                <li className="mt-2 border-t border-line pt-2">
                  <div className="flex items-center gap-2 px-3.5 pb-1.5">
                    <span
                      aria-hidden="true"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-control bg-primary text-xs font-bold text-white"
                    >
                      {initials}
                    </span>
                    <span className="truncate text-sm font-bold text-ink">
                      {user.name || "Kontributor"}
                    </span>
                  </div>
                  <SignOutButton
                    userName={user.name}
                    className="flex min-h-12 w-full items-center rounded-control border border-line-strong px-3.5 text-left text-base font-bold text-ink"
                  >
                    Keluar
                  </SignOutButton>
                </li>
              </>
            )}
          </ul>
        </nav>
      )}
    </header>
  );
}
