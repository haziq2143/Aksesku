"use client";

import type { ReactNode } from "react";
import { AlertIcon, CheckIcon, XIcon } from "./Icons";

export type ToastAlertProps = {
  tone: "success" | "error" | "info";
  title?: string;
  children: ReactNode;
  onClose?: () => void;
  className?: string;
};

export function ToastAlert({
  tone,
  title,
  children,
  onClose,
  className = "",
}: ToastAlertProps) {
  const isError = tone === "error";

  const toneClasses =
    tone === "success"
      ? "border-score-very bg-score-very-tint text-ink"
      : tone === "error"
        ? "border-score-limited bg-score-limited-tint text-ink"
        : "border-primary bg-primary-tint text-ink";

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      className={`flex items-start justify-between gap-3 rounded-card border-2 px-4 py-3 text-base ${toneClasses} ${className}`}
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 shrink-0">
          {tone === "success" ? (
            <CheckIcon size={18} className="text-score-very" />
          ) : (
            <AlertIcon
              size={18}
              className={isError ? "text-score-limited" : "text-primary"}
            />
          )}
        </span>
        <div className="max-w-prose space-y-0.5">
          {title && <p className="font-bold">{title}</p>}
          <div className="text-sm sm:text-base">{children}</div>
        </div>
      </div>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup pemberitahuan"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink hover:bg-surface/60"
        >
          <XIcon size={18} />
        </button>
      )}
    </div>
  );
}
