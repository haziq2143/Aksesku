"use client";

import Link from "next/link";
import {
  getScoreLabel,
  toDisplayScore,
  type ProfileApiCode,
  type ScoreLabelKey,
} from "@/config/scoring";
import {
  ChevronRightIcon,
  ScoreShapeIcon,
} from "@/components/ui";
import type { MapPlaceMarker } from "./LeafletMapCanvas";
import { CategoryIcon } from "./CategoryIcon";
import { getCategoryIconColor, getCategoryIconTint } from "./category-icons";

const PILL_CLASS: Record<ScoreLabelKey, string> = {
  very_accessible: "bg-score-very-tint text-ink border-score-very",
  fairly_accessible: "bg-score-fair-tint text-ink border-score-fair",
  limited: "bg-score-limited-tint text-ink border-score-limited",
  hard_to_access: "bg-score-hard-tint text-ink border-score-hard",
  unavailable: "bg-score-unavailable-tint text-ink border-score-unavailable border-dashed",
};

const ICON_COLOR: Record<ScoreLabelKey, string> = {
  very_accessible: "text-score-very",
  fairly_accessible: "text-score-fair",
  limited: "text-score-limited",
  hard_to_access: "text-score-hard",
  unavailable: "text-score-unavailable",
};

const TRACK_FILL: Record<ScoreLabelKey, string> = {
  very_accessible: "bg-score-very",
  fairly_accessible: "bg-score-fair",
  limited: "bg-score-limited",
  hard_to_access: "bg-score-hard",
  unavailable: "bg-line-strong",
};

const SHORT_LABEL: Record<ScoreLabelKey, string> = {
  very_accessible: "Sangat aksesibel",
  fairly_accessible: "Cukup aksesibel",
  limited: "Terbatas",
  hard_to_access: "Sulit diakses",
  unavailable: "Belum ada",
};

type MapPlaceCardProps = {
  place: MapPlaceMarker;
  profile: ProfileApiCode;
  selected: boolean;
  onSelect: (id: string) => void;
};

/**
 * Kartu fasilitas individual di kolom tengah `/map` (terinspirasi dari referensi
 * feed kartu bersih dengan progress track & border tegas saat terpilih).
 */
export function MapPlaceCard({
  place,
  profile,
  selected,
  onSelect,
}: MapPlaceCardProps) {
  const token = getScoreLabel(place.score);
  const rounded = toDisplayScore(place.score);
  const fillPercent = rounded === null ? 0 : Math.max(4, Math.min(100, rounded));

  return (
    <article
      className={`rounded-card bg-surface transition-all ${
        selected
          ? "border-2 border-primary shadow-[0_4px_14px_rgba(14,90,107,0.14)] ring-4 ring-primary-tint"
          : "border border-line/80 shadow-[var(--shadow-card)] hover:border-line-strong hover:shadow-[0_6px_18px_rgba(16,34,43,0.08)]"
      }`}
    >
      {/* Area klik utama memilih & memusatkan peta */}
      <button
        type="button"
        onClick={() => onSelect(place.id)}
        aria-pressed={selected}
        className="block w-full rounded-t-card p-3.5 text-left focus-visible:relative focus-visible:z-10"
      >
        {/* Baris atas: Nama + Pill status */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2">
            <span
              aria-hidden="true"
              className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]"
              style={{
                backgroundColor: getCategoryIconTint(place.category.slug),
                color: getCategoryIconColor(place.category.slug),
              }}
            >
              <CategoryIcon slug={place.category.slug} size={16} />
            </span>
            <h2 className="line-clamp-2 font-display text-base font-bold leading-snug text-ink">
              {place.name}
            </h2>
          </div>

          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-pill border px-2 py-0.5 text-xs font-bold ${PILL_CLASS[token.label_key]}`}
          >
            <ScoreShapeIcon
              icon={token.icon}
              size={12}
              className={ICON_COLOR[token.label_key]}
            />
            <span>{SHORT_LABEL[token.label_key]}</span>
          </span>
        </div>

        {/* Baris tengah: Progress bar skor aksesibilitas */}
        <div className="mt-3 space-y-1.5">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-pill ${TRACK_FILL[token.label_key]}`}
            />
            <div className="h-2.5 flex-1 overflow-hidden rounded-pill bg-canvas">
              <div
                className={`h-full rounded-pill transition-[width] duration-200 ${TRACK_FILL[token.label_key]}`}
                style={{ width: `${fillPercent}%` }}
              />
            </div>
            <span className="shrink-0 font-display text-sm font-bold text-ink tabular-nums">
              {rounded === null ? "—" : `${rounded}/100`}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
            <span className="truncate">{place.category.name}</span>
            <span className="shrink-0">
              {place.score === null
                ? "Belum ada checklist"
                : `${place.contributor_count} kontributor`}
            </span>
          </div>
        </div>
      </button>

      {/* Baris bawah: Metadata kualitas data + aksi cepat */}
      <div className="flex items-center justify-between gap-2 border-t border-line/70 px-3.5 py-2">
        <div className="min-w-0">
          {place.score !== null && place.data_limited ? (
            <span className="inline-flex items-center rounded-pill border border-dashed border-ink-muted bg-canvas px-2 py-0.5 text-xs font-bold text-ink">
              Data terbatas
            </span>
          ) : (
            <span className="text-xs text-ink-muted">
              {place.score === null ? "Jadilah penilai pertama" : "Skor tersedia"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <Link
            href={`/places/${place.id}/contribute`}
            className="aksesku-press inline-flex min-h-11 items-center rounded-pill bg-canvas px-3.5 text-xs font-bold text-ink hover:bg-primary-tint hover:text-primary"
          >
            Nilai
          </Link>
          <Link
            href={`/places/${place.id}?profile=${profile}`}
            className="aksesku-press inline-flex min-h-11 items-center gap-0.5 rounded-pill bg-primary-tint px-3.5 text-xs font-bold text-primary hover:bg-primary hover:text-white"
          >
            <span>Rincian</span>
            <ChevronRightIcon size={14} />
          </Link>
        </div>
      </div>
    </article>
  );
}
