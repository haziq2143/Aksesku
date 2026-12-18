import { HourglassIcon } from "./Icons";

export type DataQualityNoteProps = {
  scoreAvailable: boolean;
  contributorCount: number;
  completeness: number; // 0..1
  lastUpdated: string | null; // ISO 8601 atau null
  dataLimited: boolean;
  showExplanation?: boolean;
  className?: string;
};

function formatIndonesianDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function DataQualityNote({
  scoreAvailable,
  contributorCount,
  completeness,
  lastUpdated,
  dataLimited,
  showExplanation = true,
  className = "",
}: DataQualityNoteProps) {
  if (!scoreAvailable) {
    return (
      <div
        className={`rounded-card border border-dashed border-line-strong bg-score-unavailable-tint px-3.5 py-3 text-sm text-ink ${className}`}
      >
        <p className="font-bold">Data belum tersedia</p>
        <p className="mt-0.5 text-ink-muted">
          Belum ada penilaian untuk tempat ini. Jadilah yang pertama menilai.
        </p>
      </div>
    );
  }

  const percent = Math.round(Math.max(0, Math.min(1, completeness)) * 100);
  const formattedDate = formatIndonesianDate(lastUpdated);

  return (
    <div className={`space-y-2 text-[13px] leading-snug ${className}`}>
      <p className="text-ink-muted">
        {contributorCount} kontributor · {percent}% item terisi
        {formattedDate ? ` · diperbarui ${formattedDate}` : ""}
      </p>

      {dataLimited && (
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-pill border border-dashed border-ink-muted bg-canvas px-2.5 py-1 text-[13px] font-bold text-ink">
            <HourglassIcon size={14} className="shrink-0 text-ink-muted" />
            <span>Data terbatas</span>
          </span>
          {showExplanation && (
            <p className="max-w-prose text-sm text-ink-muted">
              Data terbatas: baru {contributorCount} kontributor dan {percent}%
              item terisi. Skor bisa berubah setelah ada penilaian lain.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
