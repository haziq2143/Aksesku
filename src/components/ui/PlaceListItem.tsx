import { getScoreLabel, toDisplayScore, type ScoreLabelKey } from "@/config/scoring";
import { ChevronRightIcon, ScoreShapeIcon } from "./Icons";

export type PlaceListItemProps = {
  id: string;
  name: string;
  categoryName: string;
  score: number | null;
  dataLimited: boolean;
  contributorCount: number;
  selected?: boolean;
  onSelect?: (id: string) => void;
};

const SCORE_PILL_BG: Record<ScoreLabelKey, string> = {
  very_accessible: "bg-score-very text-white",
  fairly_accessible: "bg-score-fair text-white",
  limited: "bg-score-limited text-white",
  hard_to_access: "bg-score-hard text-white",
  unavailable: "bg-score-unavailable text-white",
};

/**
 * Item daftar lokasi (docs/DESIGN.md §4):
 * Dipisah garis --line tanpa bayangan kartu; saat terpilih memakai latar
 * --primary-tint + bar kiri 4px --primary.
 */
export function PlaceListItem({
  id,
  name,
  categoryName,
  score,
  dataLimited,
  contributorCount,
  selected = false,
  onSelect,
}: PlaceListItemProps) {
  const token = getScoreLabel(score);
  const rounded = toDisplayScore(score);

  return (
    <button
      type="button"
      onClick={() => onSelect?.(id)}
      aria-pressed={selected}
      className={`group flex min-h-18 w-full items-center justify-between gap-3 border-b border-line px-4 py-3.5 text-left transition-colors ${
        selected
          ? "border-l-4 border-l-primary bg-primary-tint"
          : "border-l-4 border-l-transparent bg-surface hover:bg-canvas"
      }`}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-2">
          <span className="line-clamp-2 font-display text-[17px] font-bold leading-snug text-ink">
            {name}
          </span>
        </div>

        <p className="truncate text-sm text-ink-muted">{categoryName}</p>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-ink-muted">
          <span className="font-bold text-ink">{token.label}</span>
          <span className="sr-only">
            {rounded === null
              ? "Skor belum tersedia."
              : `Skor ${rounded} dari 100.`}
          </span>
          {score !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span>{contributorCount} kontributor</span>
            </>
          )}
          {score !== null && dataLimited && (
            <>
              <span aria-hidden="true">·</span>
              <span className="rounded-pill border border-dashed border-ink-muted px-1.5 py-0.2 text-[12px] font-bold text-ink">
                Data terbatas
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <div
          className={`flex min-w-[54px] flex-col items-center justify-center rounded-card px-2 py-1.5 ${SCORE_PILL_BG[token.label_key]}`}
          aria-hidden="true"
        >
          <ScoreShapeIcon icon={token.icon} size={15} className="text-white" />
          <span className="mt-0.5 font-display text-base font-bold leading-none tabular-nums">
            {rounded === null ? "—" : rounded}
          </span>
        </div>
        <ChevronRightIcon
          size={18}
          className="text-ink-muted transition-transform group-hover:translate-x-0.5"
        />
      </div>
    </button>
  );
}
