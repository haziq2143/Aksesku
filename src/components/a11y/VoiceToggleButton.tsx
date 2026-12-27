"use client";

import { useVoiceGuide } from "./VoiceGuideProvider";

function SpeakerIcon({ active, size = 18 }: { active: boolean; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M11 5L6 9H3v6h3l5 4V5Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {active ? (
        <>
          <path
            d="M15.5 8.5a5 5 0 0 1 0 7"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M18.5 5.5a9 9 0 0 1 0 13"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      ) : (
        <path
          d="M15.5 9.5a3.5 3.5 0 0 1 0 5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export function VoiceToggleButton({
  compact = false,
  fullWidth = false,
  className = "",
}: {
  compact?: boolean;
  fullWidth?: boolean;
  className?: string;
}) {
  const { supported, enabled, speaking, toggleEnabled, stop } = useVoiceGuide();

  if (!supported) {
    return null;
  }

  return (
    <div
      className={`inline-flex items-center gap-1.5 ${
        fullWidth ? "w-full" : ""
      } ${className}`}
    >
      <button
        type="button"
        data-voice-skip="true"
        aria-pressed={enabled}
        aria-label={
          enabled
            ? "Matikan mode suara bawaan web (Alt+S)"
            : "Aktifkan mode suara bawaan web (Alt+S)"
        }
        title="Panduan suara bawaan web (Alt+S)"
        onClick={toggleEnabled}
        className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-control border px-3 text-sm font-bold transition-colors ${
          fullWidth ? "flex-1" : ""
        } ${
          enabled
            ? "border-primary bg-primary text-white hover:bg-primary-hover"
            : "border-line-strong bg-surface text-ink hover:border-primary hover:bg-primary-tint hover:text-primary"
        }`}
      >
        <SpeakerIcon active={enabled} size={17} />
        <span className={compact ? "hidden sm:inline" : ""}>
          {enabled ? "Suara aktif" : "Mode suara"}
        </span>
      </button>

      {speaking && (
        <button
          type="button"
          data-voice-skip="true"
          onClick={stop}
          aria-label="Hentikan suara sekarang"
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-control border-2 border-score-limited bg-score-limited-tint px-3 text-xs font-bold text-ink"
        >
          Diam
        </button>
      )}
    </div>
  );
}
