"use client";

import { useState } from "react";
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

  function handleSelect(profile: ProfileApiCode, name: string) {
    if (disabled || profile === value) return;
    onChange(profile);
    setAnnouncement(`Menampilkan skor untuk ${name.toLowerCase()}.`);
  }

  return (
    <div className={className}>
      {showHeading && (
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <p id="profile-switcher-label" className="text-sm font-bold text-ink">
            Tampilkan skor untuk
          </p>
        </div>
      )}

      <div
        role="radiogroup"
        aria-label={showHeading ? undefined : "Tampilkan skor untuk"}
        aria-labelledby={showHeading ? "profile-switcher-label" : undefined}
        className="grid grid-cols-4 gap-1 rounded-card border border-line bg-canvas p-1"
      >
        {PROFILES.map((profile) => {
          const isSelected = value === profile.apiCode;
          return (
            <button
              key={profile.apiCode}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => handleSelect(profile.apiCode, profile.name)}
              className={`relative flex flex-col items-center justify-center gap-1 rounded-control px-1.5 text-center font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                compact ? "min-h-13 py-1.5 text-[13px]" : "min-h-14 py-2 text-sm"
              } ${
                isSelected
                  ? "bg-primary text-white"
                  : "bg-transparent text-ink hover:bg-surface"
              }`}
            >
              <span className="flex items-center gap-1">
                <ProfileIcon profile={profile.apiCode} size={18} />
                {isSelected && <CheckIcon size={13} />}
              </span>
              <span className="leading-tight">{profile.name}</span>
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
