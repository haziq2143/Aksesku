"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { signOut } from "next-auth/react";
import { Button } from "@/components/ui";

type SignOutButtonProps = {
  userName?: string | null;
  className?: string;
  title?: string;
  children: ReactNode;
};

export function SignOutButton({
  userName,
  className = "",
  title,
  children,
}: SignOutButtonProps) {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signingOutRef = useRef(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const displayName = userName?.trim() || "Akun AksesKu";

  useEffect(() => {
    signingOutRef.current = signingOut;
  }, [signingOut]);

  useEffect(() => {
    if (!open) return;

    const trigger = triggerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current
      ?.querySelector<HTMLButtonElement>('[data-signout-cancel="true"]')
      ?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (!signingOutRef.current) setOpen(false);
        return;
      }

      if (event.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => !element.hasAttribute("disabled"));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (trigger && document.contains(trigger)) {
        trigger.focus();
      }
    };
  }, [open]);

  function closeDialog() {
    if (signingOutRef.current) return;
    setError(null);
    setOpen(false);
    triggerRef.current?.focus();
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setError(null);

    try {
      await signOut({ callbackUrl: "/" });
    } catch {
      setSigningOut(false);
      setError("Gagal keluar. Periksa koneksi internet lalu coba lagi.");
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        title={title}
        className={className}
      >
        {children}
      </button>

      {open &&
        createPortal(
          <div
            data-signout-dialog="true"
            className="fixed inset-0 z-[1000] flex items-center justify-center bg-ink/60 p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeDialog();
            }}
          >
            <div
              ref={panelRef}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby={titleId}
              aria-describedby={descriptionId}
              className="w-full max-w-md rounded-card border border-line bg-surface p-5 shadow-float sm:p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h2
                    id={titleId}
                    className="font-display text-xl font-bold text-ink"
                  >
                    Keluar dari akun?
                  </h2>
                  <p id={descriptionId} className="text-base leading-7 text-ink-muted">
                    Kamu akan keluar dari akun{" "}
                    <strong className="text-ink">{displayName}</strong>. Data
                    yang sudah tersimpan tetap aman.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeDialog}
                  disabled={signingOut}
                  aria-label="Tutup dialog keluar"
                  className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink-muted hover:bg-canvas hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 20 20"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M4.5 4.5l11 11M15.5 4.5l-11 11"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </div>

              {error && (
                <p
                  role="alert"
                  className="mt-4 rounded-control border border-score-limited bg-score-limited-tint px-3 py-2 text-sm font-bold text-ink"
                >
                  {error}
                </p>
              )}

              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  data-signout-cancel="true"
                  variant="secondary"
                  disabled={signingOut}
                  onClick={closeDialog}
                >
                  Batal
                </Button>
                <Button
                  variant="danger-outline"
                  loading={signingOut}
                  loadingLabel="Mengeluarkan akun..."
                  onClick={() => void handleSignOut()}
                >
                  Ya, keluar
                </Button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
