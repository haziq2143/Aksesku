import { getScoreLabel, type ScoreLabelKey } from "@/config/scoring";

export type CategoryBarProps = {
  code: string;
  name: string;
  score: number | null;
  answeredCount?: number;
  totalCount?: number;
  className?: string;
};

const BAR_COLOR_BY_KEY: Record<ScoreLabelKey, string> = {
  very_accessible: "bg-score-very",
  fairly_accessible: "bg-score-fair",
  limited: "bg-score-limited",
  hard_to_access: "bg-score-hard",
  unavailable: "bg-line-strong",
};

export function CategoryBar({
  code,
  name,
  score,
  answeredCount,
  totalCount,
  className = "",
}: CategoryBarProps) {
  const token = getScoreLabel(score);
  const clamped =
    score === null ? 0 : Math.max(0, Math.min(100, Math.round(score)));
  const hasCoverage =
    typeof answeredCount === "number" && typeof totalCount === "number";

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="flex flex-wrap items-center gap-2 font-bold text-ink">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-control bg-canvas font-display text-xs font-bold text-primary ring-1 ring-line">
            {code}
          </span>
          <span>{name}</span>
          {hasCoverage && (
            <span className="text-[12px] font-normal text-ink-muted tabular-nums">
              ({answeredCount}/{totalCount} item)
            </span>
          )}
        </span>
        <span className="shrink-0 font-bold text-ink">
          {score === null ? (
            <span className="text-[13px] font-normal text-ink-muted">
              Belum ada data
            </span>
          ) : (
            <span className="flex items-baseline gap-1.5">
              <span className="font-display text-base tabular-nums">
                {clamped}
              </span>
              <span className="text-[12px] font-normal text-ink-muted">
                / 100
              </span>
              <span className="sr-only"> — {token.label}</span>
            </span>
          )}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`${code} ${name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={score === null ? undefined : clamped}
        aria-valuetext={
          score === null
            ? "Belum ada data"
            : `${clamped} dari 100 (${token.label})${
                hasCoverage ? `, ${answeredCount} dari ${totalCount} item terjawab` : ""
              }`
        }
        className="h-2.5 w-full overflow-hidden rounded-pill bg-canvas ring-1 ring-line"
      >
        <div
          className={`h-full rounded-pill transition-[width] duration-200 ${BAR_COLOR_BY_KEY[token.label_key]}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
