"use client";

import { useState } from "react";
import { useVoiceGuide } from "./VoiceGuideProvider";

type ReadAloudButtonProps = {
  text: string;
  label?: string;
  stopLabel?: string;
  className?: string;
};

/**
 * Tombol opt-in untuk membacakan ringkasan informasi dalam Bahasa Indonesia (id-ID)
 * langsung dari browser menggunakan Web Speech API.
 */
export function ReadAloudButton({
  text,
  label = "Bacakan ringkasan",
  stopLabel = "Hentikan suara",
  className = "",
}: ReadAloudButtonProps) {
  const { supported, speaking, speak, stop } = useVoiceGuide();
  const [activeHere, setActiveHere] = useState(false);

  if (!supported) {
    return null;
  }

  const isReadingThis = speaking && activeHere;

  function handleClick() {
    if (isReadingThis) {
      stop();
      setActiveHere(false);
      return;
    }
    setActiveHere(true);
    speak(text, { force: true });
  }

  return (
    <button
      type="button"
      data-voice-skip="true"
      data-voice-read-page="true"
      aria-pressed={isReadingThis}
      onClick={handleClick}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-control border-2 px-3.5 text-sm font-bold transition-colors ${
        isReadingThis
          ? "border-score-limited bg-score-limited-tint text-ink"
          : "border-primary bg-primary-tint text-ink hover:bg-primary hover:text-white"
      } ${className}`}
    >
      <svg
        width="17"
        height="17"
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
      </svg>
      <span>{isReadingThis ? stopLabel : label}</span>
    </button>
  );
}
