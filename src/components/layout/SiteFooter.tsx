"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function SiteFooter({
  isDev,
  isAdmin = false,
}: {
  isDev: boolean;
  isAdmin?: boolean;
}) {
  const pathname = usePathname();

  // Di halaman peta layar penuh (/map), peta mengisi viewport; footer ditampilkan di landing & halaman lain
  if (
    pathname === "/" ||
    pathname === "/map" ||
    pathname === "/login" ||
    pathname === "/register"
  ) {
    return null;
  }

  return (
    <footer className="border-t border-line bg-surface pb-[calc(5.25rem+env(safe-area-inset-bottom))] text-sm text-ink-muted xl:pb-0">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="max-w-prose">
          <strong className="text-ink">AksesKu</strong>: skor berasal dari
          penilaian kontributor yang sudah dimoderasi, bukan sertifikasi resmi.
        </p>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span>Peta oleh kontributor OpenStreetMap</span>
          {isDev && isAdmin && (
            <Link
              href="/dev/components"
              className="inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-2"
            >
              Sistem desain (dev)
            </Link>
          )}
        </div>
      </div>
    </footer>
  );
}
