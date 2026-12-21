import {
  getScoreLabel,
  toDisplayScore,
  type ScoreLabelKey,
} from "@/config/scoring";
import { ScoreShapeIcon } from "./Icons";

export type ScoreBadgeProps = {
  score: number | null;
  variant?: "solid" | "tint";
  size?: "sm" | "md" | "lg";
  showNumber?: boolean;
  className?: string;
};

const SOLID_BG_BY_KEY: Record<ScoreLabelKey, string> = {
  very_accessible: "bg-score-very text-white",
  fairly_accessible: "bg-score-fair text-white",
  limited: "bg-score-limited text-white",
  hard_to_access: "bg-score-hard text-white",
  unavailable: "bg-score-unavailable text-white",
};

/**
 * Varian tint SELALU memakai teks --ink di atas latar tint (rasio 13,1-14,3:1)
 * sesuai docs/DESIGN.md §2.2.
 */
const TINT_BG_BY_KEY: Record<ScoreLabelKey, string> = {
  very_accessible: "bg-score-very-tint text-ink border border-score-very",
  fairly_accessible: "bg-score-fair-tint text-ink border border-score-fair",
  limited: "bg-score-limited-tint text-ink border border-score-limited",
  hard_to_access: "bg-score-hard-tint text-ink border border-score-hard",
  unavailable:
    "bg-score-unavailable-tint text-ink border border-dashed border-score-unavailable",
};

const ICON_COLOR_ON_TINT: Record<ScoreLabelKey, string> = {
  very_accessible: "text-score-very",
  fairly_accessible: "text-score-fair",
  limited: "text-score-limited",
  hard_to_access: "text-score-hard",
  unavailable: "text-score-unavailable",
};

export function ScoreBadge({
  score,
  variant = "solid",
  size = "md",
  showNumber = true,
  className = "",
}: ScoreBadgeProps) {
  const token = getScoreLabel(score);
  const displayScore = toDisplayScore(score);
  const formattedScore = displayScore === null ? null : displayScore.toString();

  const surfaceClass =
    variant === "solid"
      ? SOLID_BG_BY_KEY[token.label_key]
      : TINT_BG_BY_KEY[token.label_key];

  const iconClass =
    variant === "solid" ? "text-white" : ICON_COLOR_ON_TINT[token.label_key];

  const sizeClass =
    size === "lg"
      ? "px-4 py-2 text-base gap-2.5"
      : size === "sm"
        ? "px-2.5 py-1 text-[13px] gap-1.5"
        : "px-3 py-1.5 text-sm gap-2";

  const iconSize = size === "lg" ? 22 : size === "sm" ? 15 : 18;

  return (
    <span
      className={`inline-flex items-center rounded-pill font-bold leading-snug ${surfaceClass} ${sizeClass} ${className}`}
    >
      <ScoreShapeIcon
        icon={token.icon}
        size={iconSize}
        className={`shrink-0 ${iconClass}`}
      />
      {showNumber && formattedScore !== null && (
        <span
          className={`tabular-nums font-display font-bold leading-none ${
            size === "lg" ? "text-2xl" : size === "sm" ? "text-sm" : "text-base"
          }`}
        >
          {formattedScore}
        </span>
      )}
      <span>{token.label}</span>
    </span>
  );
}
