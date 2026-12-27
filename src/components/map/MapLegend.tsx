"use client";

import { useEffect, useRef, useState } from "react";
import { SCORE_LABELS, type ScoreLabelKey } from "@/config/scoring";
import { ScoreShapeIcon, XIcon } from "@/components/ui";
import { CATEGORY_ICON_ITEMS } from "./category-icons";
import { CategoryIcon } from "./CategoryIcon";

const LEGEND_KEYS: ScoreLabelKey[] = [
  "very_accessible",
  "fairly_accessible",
  "limited",
  "hard_to_access",
  "unavailable",
];

const SWATCH_CLASS: Record<ScoreLabelKey, string> = {
  very_accessible: "bg-score-very",
  fairly_accessible: "bg-score-fair",
  limited: "bg-score-limited",
  hard_to_access: "bg-score-hard",
  unavailable: "bg-score-unavailable",
};

export function MapLegend() {
  const [open, setOpen] = useState(false);
  const asideRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        toggleRef.current?.focus();
      }
    }
    function handlePointerDown(event: PointerEvent) {
      if (
        asideRef.current &&
        event.target instanceof Node &&
        !asideRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open]);

  function handleClose() {
    setOpen(false);
    toggleRef.current?.focus();
  }

  return (
    <aside
      ref={asideRef}
      aria-label="Legenda skor aksesibilitas"
      className="pointer-events-auto relative"
    >
      <button
        ref={toggleRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls="map-legend-panel"
        className="inline-flex min-h-11 min-w-11 items-center gap-1.5 rounded-pill border border-line bg-surface px-2.5 text-xs font-bold text-ink shadow-float hover:bg-primary-tint hover:text-primary sm:gap-2 sm:px-3.5 sm:text-sm"
      >
        <ScoreShapeIcon
          icon="circle-check"
          size={16}
          className="shrink-0 text-score-very"
        />
        <span>{open ? "Tutup legenda" : "Legenda"}</span>
      </button>

      {open && (
        <div
          id="map-legend-panel"
          className="aksesku-glass-float aksesku-card-swap absolute bottom-full left-0 z-[430] mb-2 max-h-[min(52dvh,360px)] w-[min(calc(100vw-24px),264px)] overflow-y-auto rounded-card border p-3 lg:max-h-[min(65dvh,440px)]"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-ink">
              Arti bentuk dan warna pin
            </p>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Tutup legenda"
              className="-my-2 -mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink-muted hover:bg-canvas hover:text-ink"
            >
              <XIcon size={16} />
            </button>
          </div>

          <ul className="space-y-1.5 text-xs">
            <li className="flex items-center gap-2 text-ink">
              <span
                aria-hidden="true"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-pill border-2 border-surface bg-primary text-xs font-bold text-white"
              >
                12
              </span>
              <span className="leading-tight">
                Kelompok tempat (pilih untuk perbesar)
              </span>
            </li>
            {LEGEND_KEYS.map((key) => {
              const token = SCORE_LABELS[key];
              return (
                <li key={key} className="flex items-center gap-2 text-ink">
                  <span
                    className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-control text-white ${SWATCH_CLASS[key]}`}
                  >
                    <ScoreShapeIcon icon={token.icon} size={14} />
                  </span>
                  <span className="leading-tight">{token.label}</span>
                </li>
              );
            })}
          </ul>

          <div className="mt-2.5 border-t border-line pt-2.5">
            <p className="mb-1.5 text-xs font-bold text-ink">
              Ikon kategori fasilitas
            </p>
            <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
              {CATEGORY_ICON_ITEMS.map((item) => (
                <li
                  key={item.slug}
                  className="flex items-center gap-1.5 text-ink"
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-pill border border-surface text-white"
                    style={{ backgroundColor: item.color }}
                  >
                    <CategoryIcon slug={item.slug} size={12} />
                  </span>
                  <span className="leading-tight">{item.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </aside>
  );
}
