"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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
      className={`sticky top-0 z-50 h-[var(--header-height-mobile)] border-b border-line/80 bg-surface/95 backdrop-blur-md lg:h-[var(--header-height-desktop)] ${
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
                  className={`aksesku-press inline-flex min-h-11 items-center whitespace-nowrap rounded-pill px-3.5 text-sm font-bold transition-colors ${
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

        {/* Aksi akun + tombol suara (menu ponsel ditangani oleh BottomNavDock) */}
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
        </div>
      </div>
    </header>
  );
}
