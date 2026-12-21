"use client";

import { useEffect, useRef, useState } from "react";
import { SCORE_LABELS, type ScoreLabelKey } from "@/config/scoring";
import { ScoreShapeIcon } from "@/components/ui";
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
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  return (
    <aside
      aria-label="Legenda skor aksesibilitas"
      className="pointer-events-auto"
    >
      {/* Tombol toggle di ponsel */}
      <div className="lg:hidden">
        <button
          ref={toggleRef}
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-controls="map-legend-panel"
          className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-line bg-surface px-3.5 text-sm font-bold text-ink shadow-float"
        >
          <ScoreShapeIcon icon="circle-check" size={16} className="text-score-very" />
          <span>{open ? "Tutup legenda" : "Legenda"}</span>
        </button>
      </div>

      <div
        id="map-legend-panel"
        className={`${
          open ? "mt-2 block" : "hidden"
        } rounded-card border border-line bg-surface/95 p-3 shadow-float backdrop-blur-xs lg:block`}
      >
        <p className="mb-2 text-[13px] font-bold text-ink">
          Arti bentuk &amp; warna pin
        </p>
        <ul className="space-y-1.5 text-[13px]">
          <li className="flex items-center gap-2 text-ink">
            <span
              aria-hidden="true"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-pill border-2 border-white bg-primary text-[11px] font-bold text-white shadow-xs"
            >
              12
            </span>
            <span className="leading-tight">
              Kelompok tempat (klik untuk perbesar)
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
          <p className="mb-1.5 text-[13px] font-bold text-ink">
            Ikon kategori fasilitas
          </p>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px]">
            {CATEGORY_ICON_ITEMS.map((item) => (
              <li key={item.slug} className="flex items-center gap-1.5 text-ink">
                <span
                  aria-hidden="true"
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white text-white shadow-xs"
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
    </aside>
  );
}
