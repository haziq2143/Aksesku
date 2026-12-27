"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { PROFILES, type ProfileApiCode } from "@/config/scoring";
import { CheckIcon, ProfileIcon } from "./Icons";

export type ProfileSwitcherProps = {
  value: ProfileApiCode;
  onChange: (nextProfile: ProfileApiCode) => void;
  disabled?: boolean;
  compact?: boolean;
  showHeading?: boolean;
  className?: string;
};

/**
 * Elemen khas AksesKu (docs/DESIGN.md §1 & §4):
 * Segmented control 4 profil kebutuhan yang langsung mengubah semua pin, skor, dan urutan.
 * Keyboard: Tab masuk sekali (roving tabIndex), panah/Home/End berpindah profil.
 */
export function ProfileSwitcher({
  value,
  onChange,
  disabled = false,
  compact = false,
  showHeading = true,
  className = "",
}: ProfileSwitcherProps) {
  const [announcement, setAnnouncement] = useState("");
  const headingId = useId();
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = PROFILES.findIndex((profile) => profile.apiCode === value);
  const tabStopIndex = selectedIndex >= 0 ? selectedIndex : 0;

  function selectProfile(index: number, focusOption: boolean) {
    const profile = PROFILES[index];
    if (!profile || disabled) return;
    if (focusOption) {
      optionRefs.current[index]?.focus();
    }
    if (profile.apiCode !== value) {
      onChange(profile.apiCode);
      setAnnouncement(`Menampilkan skor untuk ${profile.name.toLowerCase()}.`);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (disabled) return;

    let nextIndex: number | null = null;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        nextIndex = (index + 1) % PROFILES.length;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        nextIndex = (index - 1 + PROFILES.length) % PROFILES.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = PROFILES.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    if (nextIndex !== null) {
      selectProfile(nextIndex, true);
    }
  }

  return (
    <div className={className}>
      {showHeading && (
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <p id={headingId} className="text-sm font-bold text-ink">
            Tampilkan skor untuk
          </p>
        </div>
      )}

      <div
        role="radiogroup"
        aria-label={showHeading ? undefined : "Tampilkan skor untuk"}
        aria-labelledby={showHeading ? headingId : undefined}
        className="grid grid-cols-2 gap-1 rounded-card border border-line/80 bg-primary-tint/55 p-1 sm:grid-cols-4"
      >
        {PROFILES.map((profile, index) => {
          const isSelected = value === profile.apiCode;
          return (
            <button
              key={profile.apiCode}
              ref={(element) => {
                optionRefs.current[index] = element;
              }}
              type="button"
              role="radio"
              data-voice-profile={profile.apiCode}
              aria-checked={isSelected}
              tabIndex={disabled ? -1 : index === tabStopIndex ? 0 : -1}
              disabled={disabled}
              onClick={() => selectProfile(index, false)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={`aksesku-press relative flex min-w-0 items-center justify-center rounded-[11px] text-center font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                compact
                  ? "min-h-11 flex-row gap-1.5 px-2 py-1.5 text-xs sm:min-h-13 sm:flex-col sm:gap-1 sm:px-1.5"
                  : "min-h-14 flex-col gap-1 px-1.5 py-2 text-xs sm:text-sm"
              } ${
                isSelected
                  ? "bg-primary text-white shadow-sm"
                  : "bg-transparent text-ink hover:bg-surface/90"
              }`}
            >
              <span className="flex shrink-0 items-center gap-1">
                <ProfileIcon profile={profile.apiCode} size={18} />
                {isSelected && <CheckIcon size={13} />}
              </span>
              <span className="whitespace-nowrap leading-tight">
                {profile.name}
              </span>
            </button>
          );
        })}
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
