"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { HeaderUser } from "@/components/layout/SiteHeader";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { useVoiceGuide } from "@/components/a11y/VoiceGuideProvider";

type BottomNavDockProps = {
  user: HeaderUser;
};

type VoiceStateDetail = {
  standbyEnabled?: boolean;
  isArmed?: boolean;
};

function HomeNavIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3.5 10.75L12 4l8.5 6.75V19.5a1 1 0 0 1-1 1h-4.75v-5.75h-5.5v5.75H4.5a1 1 0 0 1-1-1v-8.75Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MapNavIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 21s6.5-5.6 6.5-10.75a6.5 6.5 0 1 0-13 0C5.5 15.4 12 21 12 21Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="10.25" r="2.4" stroke="currentColor" strokeWidth="1.9" />
    </svg>
  );
}

function RouteNavIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="6" cy="18" r="2.5" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="18" cy="6" r="2.5" stroke="currentColor" strokeWidth="1.9" />
      <path
        d="M8.5 18H13a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h4.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoreNavIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.6" stroke="currentColor" strokeWidth="1.9" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" stroke="currentColor" strokeWidth="1.9" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" stroke="currentColor" strokeWidth="1.9" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" stroke="currentColor" strokeWidth="1.9" />
    </svg>
  );
}

function MicNavIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="9" y="3" width="6" height="10.5" rx="3" stroke="currentColor" strokeWidth="2.1" />
      <path
        d="M5.75 11.25a6.25 6.25 0 0 0 12.5 0M12 17.5v3.5M8.75 21h6.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ScannerNavIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 8.5V6a2 2 0 0 1 2-2h2.5M20 8.5V6a2 2 0 0 0-2-2h-2.5M4 15.5V18a2 2 0 0 0 2 2h2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="2.75" stroke="currentColor" strokeWidth="1.9" />
    </svg>
  );
}

function PlusPlaceNavIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth="1.9" />
      <path d="M12 8.25v7.5M8.25 12h7.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

function ListNavIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M9 7h11M9 12h11M9 17h11" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="5" cy="7" r="1.25" fill="currentColor" />
      <circle cx="5" cy="12" r="1.25" fill="currentColor" />
      <circle cx="5" cy="17" r="1.25" fill="currentColor" />
    </svg>
  );
}

function ShieldNavIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3.5l7 2.8v5.4c0 4.3-2.9 7.6-7 8.8-4.1-1.2-7-4.5-7-8.8V6.3l7-2.8Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="M9 12l2 2 4-4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SpeakerNavIcon({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M11 5L6 9H3v6h3l5 4V5Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      {active ? (
        <path
          d="M15.5 8.5a5 5 0 0 1 0 7M18.25 6a8.5 8.5 0 0 1 0 12"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      ) : (
        <path d="M16 9.5l4.5 5M20.5 9.5L16 14.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      )}
    </svg>
  );
}

function CloseNavIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

function UserNavIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8.25" r="3.5" stroke="currentColor" strokeWidth="1.9" />
      <path
        d="M5 19.5c0-3.2 3.1-5.5 7-5.5s7 2.3 7 5.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

function TextCmdNavIcon() {
  return (
    <span aria-hidden="true" className="text-xs font-bold leading-none">
      Aa
    </span>
  );
}

function HelpNavIcon() {
  return (
    <span aria-hidden="true" className="text-sm font-bold leading-none">
      ?
    </span>
  );
}

export function BottomNavDock({ user }: BottomNavDockProps) {
  const pathname = usePathname();
  const { supported: voiceSupported, enabled: voiceEnabled, toggleEnabled: toggleVoiceGuide } = useVoiceGuide();
  const [moreOpen, setMoreOpen] = useState(false);
  const [voiceState, setVoiceState] = useState<{ standbyEnabled: boolean; isArmed: boolean }>({
    standbyEnabled: false,
    isArmed: false,
  });

  const moreButtonRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function onVoiceState(event: Event) {
      const custom = event as CustomEvent<VoiceStateDetail>;
      setVoiceState({
        standbyEnabled: Boolean(custom.detail?.standbyEnabled),
        isArmed: Boolean(custom.detail?.isArmed),
      });
    }
    window.addEventListener("aksesku:voice-state", onVoiceState);
    return () => window.removeEventListener("aksesku:voice-state", onVoiceState);
  }, []);

  useEffect(() => {
    if (!moreOpen) return;

    // Tutup overlay suara/ketik perintah lain agar tidak pernah bertumpuk dengan popover Lainnya
    window.dispatchEvent(new CustomEvent("aksesku:voice-dismiss-overlays"));

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        // Biarkan dialog konfirmasi keluar menangani Escape terlebih dahulu
        if (document.querySelector('[data-signout-dialog="true"]')) return;
        event.preventDefault();
        setMoreOpen(false);
        moreButtonRef.current?.focus();
      }
    }

    function onPointerDown(event: PointerEvent) {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (moreButtonRef.current?.contains(target)) return;
      // Jangan tutup popover saat klik berada di dalam portal dialog keluar agar tombol "Ya, keluar" tidak ter-unmount sebelum onClick berjalan
      if (target.closest('[data-signout-dialog="true"]')) return;
      setMoreOpen(false);
    }

    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [moreOpen]);

  if (pathname === "/login" || pathname === "/register") {
    return null;
  }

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

  const moreRouteActive =
    pathname.startsWith("/scanner") ||
    pathname.startsWith("/places/new") ||
    pathname.startsWith("/me/submissions") ||
    pathname.startsWith("/admin");

  const aiLabel = voiceState.isArmed
    ? "Dengar"
    : voiceState.standbyEnabled
      ? "Siaga"
      : "AI Suara";

  const aiAriaLabel = voiceState.isArmed
    ? "Sedang mendengarkan perintah suara Halo AksesKu"
    : voiceState.standbyEnabled
      ? "Mode siaga Halo AksesKu aktif. Ketuk untuk bicara perintah."
      : "Aktifkan asisten suara Halo AksesKu";

  function handleVoiceTrigger() {
    setMoreOpen(false);
    window.dispatchEvent(new CustomEvent("aksesku:voice-trigger"));
  }

  function handleToggleTextCmd() {
    setMoreOpen(false);
    window.dispatchEvent(new CustomEvent("aksesku:voice-toggle-text"));
  }

  function handleToggleVoiceHelp() {
    setMoreOpen(false);
    window.dispatchEvent(new CustomEvent("aksesku:voice-toggle-help"));
  }

  function handleCloseMore() {
    setMoreOpen(false);
    moreButtonRef.current?.focus();
  }

  return (
    <div
      data-voice-skip="true"
      className="fixed inset-x-0 bottom-0 z-[550] xl:hidden"
    >
      {/* Popover menu "Lainnya" 2 kolom tanpa pemotongan teks */}
      {moreOpen && (
        <div
          ref={popoverRef}
          id="mobile-dock-more-panel"
          role="dialog"
          aria-modal="false"
          aria-label="Menu dan fitur AksesKu"
          className="aksesku-glass-float aksesku-card-swap absolute bottom-[calc(104px+env(safe-area-inset-bottom))] left-3 right-3 mx-auto max-h-[calc(100dvh-176px-env(safe-area-inset-bottom))] max-w-[460px] overflow-y-auto rounded-[24px] border p-4 shadow-float sm:left-auto sm:right-4 sm:w-[400px]"
        >
          <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
            <div>
              <p className="font-display text-base font-bold leading-tight text-ink">
                Menu &amp; Fitur AksesKu
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Fitur tambahan, kontrol suara, dan akun
              </p>
            </div>
            <button
              type="button"
              onClick={handleCloseMore}
              aria-label="Tutup menu lainnya"
              className="aksesku-press -mr-1.5 -mt-1.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-transparent text-ink-muted hover:border-line hover:bg-canvas hover:text-ink"
            >
              <CloseNavIcon />
            </button>
          </div>

          <div className="mt-3 space-y-4">
            {/* Grup 1: Fitur Utama */}
            <section aria-labelledby="dock-group-features">
              <h2
                id="dock-group-features"
                className="mb-2 text-[11px] font-bold uppercase tracking-wider text-ink-muted"
              >
                Fitur Utama
              </h2>
              <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
                <Link
                  href="/scanner"
                  aria-current={isActive("/scanner") ? "page" : undefined}
                  onClick={() => setMoreOpen(false)}
                  className={`aksesku-press flex min-h-12 items-start gap-2.5 rounded-card border p-2.5 text-left transition-colors ${
                    isActive("/scanner")
                      ? "border-primary bg-primary-tint text-primary"
                      : "border-line bg-surface/90 text-ink hover:border-line-strong hover:bg-canvas"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] ${
                      isActive("/scanner")
                        ? "bg-primary text-white"
                        : "bg-primary-tint/70 text-primary"
                    }`}
                  >
                    <ScannerNavIcon />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold leading-snug">
                      Pemindai AR
                    </span>
                    <span className="block text-xs leading-snug text-ink-muted">
                      Cek hambatan jalur
                    </span>
                  </span>
                </Link>

                <Link
                  href="/places/new"
                  aria-current={isActive("/places/new") ? "page" : undefined}
                  onClick={() => setMoreOpen(false)}
                  className={`aksesku-press flex min-h-12 items-start gap-2.5 rounded-card border p-2.5 text-left transition-colors ${
                    isActive("/places/new")
                      ? "border-primary bg-primary-tint text-primary"
                      : "border-line bg-surface/90 text-ink hover:border-line-strong hover:bg-canvas"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] ${
                      isActive("/places/new")
                        ? "bg-primary text-white"
                        : "bg-primary-tint/70 text-primary"
                    }`}
                  >
                    <PlusPlaceNavIcon />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold leading-snug">
                      Tambah lokasi
                    </span>
                    <span className="block text-xs leading-snug text-ink-muted">
                      Laporkan fasilitas
                    </span>
                  </span>
                </Link>

                {user && (
                  <Link
                    href="/me/submissions"
                    aria-current={isActive("/me/submissions") ? "page" : undefined}
                    onClick={() => setMoreOpen(false)}
                    className={`aksesku-press flex min-h-12 items-start gap-2.5 rounded-card border p-2.5 text-left transition-colors ${
                      isActive("/me/submissions")
                        ? "border-primary bg-primary-tint text-primary"
                        : "border-line bg-surface/90 text-ink hover:border-line-strong hover:bg-canvas"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control ${
                        isActive("/me/submissions")
                          ? "bg-primary text-white"
                          : "bg-canvas text-ink"
                      }`}
                    >
                      <ListNavIcon />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold leading-snug">
                        Kontribusi saya
                      </span>
                      <span className="block text-xs leading-snug text-ink-muted">
                        Riwayat laporan
                      </span>
                    </span>
                  </Link>
                )}

                {user?.role === "ADMIN" && (
                  <Link
                    href="/admin"
                    aria-current={isActive("/admin") ? "page" : undefined}
                    onClick={() => setMoreOpen(false)}
                    className={`aksesku-press flex min-h-12 items-start gap-2.5 rounded-card border p-2.5 text-left transition-colors ${
                      isActive("/admin")
                        ? "border-primary bg-primary-tint text-primary"
                        : "border-line bg-surface/90 text-ink hover:border-line-strong hover:bg-canvas"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control ${
                        isActive("/admin")
                          ? "bg-primary text-white"
                          : "bg-canvas text-ink"
                      }`}
                    >
                      <ShieldNavIcon />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold leading-snug">
                        Moderasi
                      </span>
                      <span className="block text-xs leading-snug text-ink-muted">
                        Tinjau antrean data
                      </span>
                    </span>
                  </Link>
                )}
              </div>
            </section>

            {/* Grup 2: Aksesibilitas & Akun */}
            <section aria-labelledby="dock-group-a11y">
              <h2
                id="dock-group-a11y"
                className="mb-2 text-[11px] font-bold uppercase tracking-wider text-ink-muted"
              >
                Aksesibilitas &amp; Akun
              </h2>
              <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
                {voiceSupported && (
                  <button
                    type="button"
                    aria-pressed={voiceEnabled}
                    onClick={toggleVoiceGuide}
                    className={`aksesku-press flex min-h-12 items-start gap-2.5 rounded-card border p-2.5 text-left transition-colors ${
                      voiceEnabled
                        ? "border-primary bg-primary-tint text-primary"
                        : "border-line bg-surface/90 text-ink hover:border-line-strong hover:bg-canvas"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control ${
                        voiceEnabled ? "bg-primary text-white" : "bg-canvas text-ink"
                      }`}
                    >
                      <SpeakerNavIcon active={voiceEnabled} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold leading-snug">
                        Mode suara
                      </span>
                      <span className="block text-xs leading-snug text-ink-muted">
                        {voiceEnabled ? "Aktif" : "Nonaktif"}
                      </span>
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleTextCmd}
                  className="aksesku-press flex min-h-12 items-start gap-2.5 rounded-card border border-line bg-surface/90 p-2.5 text-left text-ink transition-colors hover:border-line-strong hover:bg-canvas"
                >
                  <span
                    aria-hidden="true"
                    className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-canvas text-ink"
                  >
                    <TextCmdNavIcon />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold leading-snug">
                      Ketik perintah
                    </span>
                    <span className="block text-xs leading-snug text-ink-muted">
                      Alternatif mikrofon
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleVoiceHelp}
                  className="aksesku-press flex min-h-12 items-start gap-2.5 rounded-card border border-line bg-surface/90 p-2.5 text-left text-ink transition-colors hover:border-line-strong hover:bg-canvas"
                >
                  <span
                    aria-hidden="true"
                    className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-canvas text-ink"
                  >
                    <HelpNavIcon />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold leading-snug">
                      Panduan suara
                    </span>
                    <span className="block text-xs leading-snug text-ink-muted">
                      Contoh kalimat AI
                    </span>
                  </span>
                </button>

                {!user && (
                  <Link
                    href="/register"
                    onClick={() => setMoreOpen(false)}
                    className="aksesku-press flex min-h-12 items-start gap-2.5 rounded-card border border-primary bg-surface/90 p-2.5 text-left text-primary transition-colors hover:bg-primary-tint"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-primary-tint text-primary"
                    >
                      <UserNavIcon />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold leading-snug">
                        Daftar akun
                      </span>
                      <span className="block text-xs leading-snug text-ink-muted">
                        Jadi kontributor
                      </span>
                    </span>
                  </Link>
                )}
              </div>

              {user ? (
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-card border border-line bg-canvas/90 px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary text-xs font-bold text-white"
                    >
                      {initials}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold leading-snug text-ink">
                        {user.name || "Kontributor"}
                      </p>
                      <p className="text-xs leading-snug text-ink-muted">
                        {user.role === "ADMIN" ? "Admin AksesKu" : "Kontributor"}
                      </p>
                    </div>
                  </div>
                  <SignOutButton
                    userName={user.name}
                    className="inline-flex min-h-11 shrink-0 items-center rounded-control border border-line-strong bg-surface px-3 text-sm font-bold text-ink hover:border-primary hover:bg-primary-tint hover:text-primary"
                  >
                    Keluar
                  </SignOutButton>
                </div>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMoreOpen(false)}
                  className="mt-2.5 flex min-h-11 w-full items-center justify-center rounded-control bg-primary px-4 text-sm font-bold text-white hover:bg-primary-hover"
                >
                  Masuk ke akun AksesKu
                </Link>
              )}
            </section>
          </div>
        </div>
      )}

      {/* Dock bawah dengan lekukan tengah melengkung proporsional di semua lebar layar */}
      <nav
        aria-label="Navigasi bawah utama"
        className="relative drop-shadow-[0_-4px_14px_rgba(16,34,43,0.09)]"
      >
        {/* Lapisan latar: kiri rata + lekukan SVG tengah lebar tetap 132px + kanan rata */}
        <div
          aria-hidden="true"
          className="pointer-events-none flex h-[68px] w-full items-stretch"
        >
          <div className="flex-1 border-t border-line bg-surface" />
          <svg
            width="132"
            height="68"
            viewBox="0 0 132 68"
            fill="none"
            className="h-[68px] w-[132px] shrink-0"
          >
            <path
              d="M0 0.5H16C25 0.5 29.5 6.5 32.5 14C37.5 26.5 49.5 36 66 36C82.5 36 94.5 26.5 99.5 14C102.5 6.5 107 0.5 116 0.5H132V68H0V0.5Z"
              fill="#FFFFFF"
            />
            <path
              d="M0 0.5H16C25 0.5 29.5 6.5 32.5 14C37.5 26.5 49.5 36 66 36C82.5 36 94.5 26.5 99.5 14C102.5 6.5 107 0.5 116 0.5H132"
              stroke="#C9D6DB"
              strokeWidth="1"
            />
          </svg>
          <div className="flex-1 border-t border-line bg-surface" />
        </div>

        {/* 5 slot navigasi berlabel wajib */}
        <div className="absolute inset-x-0 top-0 grid h-[68px] grid-cols-5 items-end pb-1">
          <Link
            href="/"
            aria-current={isActive("/") ? "page" : undefined}
            onClick={() => setMoreOpen(false)}
            className={`aksesku-press flex min-h-14 flex-col items-center justify-center gap-1 rounded-control px-1 transition-colors ${
              isActive("/")
                ? "text-primary"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <span
              className={`inline-flex h-8 w-11 items-center justify-center rounded-pill transition-colors ${
                isActive("/") ? "bg-primary-tint text-primary" : ""
              }`}
            >
              <HomeNavIcon />
            </span>
            <span className="whitespace-nowrap text-[11px] font-bold leading-none sm:text-xs">
              Beranda
            </span>
          </Link>

          <Link
            href="/map"
            aria-current={isActive("/map") ? "page" : undefined}
            onClick={() => setMoreOpen(false)}
            className={`aksesku-press flex min-h-14 flex-col items-center justify-center gap-1 rounded-control px-1 transition-colors ${
              isActive("/map")
                ? "text-primary"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <span
              className={`inline-flex h-8 w-11 items-center justify-center rounded-pill transition-colors ${
                isActive("/map") ? "bg-primary-tint text-primary" : ""
              }`}
            >
              <MapNavIcon />
            </span>
            <span className="whitespace-nowrap text-[11px] font-bold leading-none sm:text-xs">
              Peta
            </span>
          </Link>

          {/* Slot tengah: Tombol AI Suara melingkar terangkat di dalam lekukan */}
          <div className="relative flex min-h-14 flex-col items-center justify-end pb-0.5">
            <button
              type="button"
              onClick={handleVoiceTrigger}
              aria-pressed={voiceState.standbyEnabled}
              aria-label={aiAriaLabel}
              title={aiAriaLabel}
              className={`aksesku-press absolute -top-[28px] left-1/2 flex h-14 w-14 -translate-x-1/2 items-center justify-center rounded-pill border-4 border-surface shadow-float transition-colors ${
                voiceState.isArmed
                  ? "bg-focus text-ink"
                  : voiceState.standbyEnabled
                    ? "bg-score-very text-white"
                    : "bg-primary text-white hover:bg-primary-hover"
              }`}
            >
              <MicNavIcon />
            </button>
            <span
              aria-hidden="true"
              className={`mt-auto whitespace-nowrap pb-0.5 text-[11px] font-bold leading-none sm:text-xs ${
                voiceState.isArmed
                  ? "text-ink"
                  : voiceState.standbyEnabled
                    ? "text-score-very"
                    : "text-primary"
              }`}
            >
              {aiLabel}
            </span>
          </div>

          <Link
            href="/route"
            aria-current={isActive("/route") ? "page" : undefined}
            onClick={() => setMoreOpen(false)}
            className={`aksesku-press flex min-h-14 flex-col items-center justify-center gap-1 rounded-control px-1 transition-colors ${
              isActive("/route")
                ? "text-primary"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <span
              className={`inline-flex h-8 w-11 items-center justify-center rounded-pill transition-colors ${
                isActive("/route") ? "bg-primary-tint text-primary" : ""
              }`}
            >
              <RouteNavIcon />
            </span>
            <span className="whitespace-nowrap text-[11px] font-bold leading-none sm:text-xs">
              Rute
            </span>
          </Link>

          <button
            ref={moreButtonRef}
            type="button"
            aria-expanded={moreOpen}
            aria-controls="mobile-dock-more-panel"
            onClick={() => setMoreOpen((prev) => !prev)}
            className={`aksesku-press flex min-h-14 flex-col items-center justify-center gap-1 rounded-control px-1 transition-colors ${
              moreOpen || moreRouteActive
                ? "text-primary"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <span
              className={`inline-flex h-8 w-11 items-center justify-center rounded-pill transition-colors ${
                moreOpen || moreRouteActive ? "bg-primary-tint text-primary" : ""
              }`}
            >
              <MoreNavIcon />
            </span>
            <span className="whitespace-nowrap text-[11px] font-bold leading-none sm:text-xs">
              Lainnya
            </span>
          </button>
        </div>

        {/* Pengisi area aman bawah (home indicator iOS/Android) */}
        <div
          aria-hidden="true"
          className="h-[env(safe-area-inset-bottom)] w-full bg-surface"
        />
      </nav>
    </div>
  );
}
