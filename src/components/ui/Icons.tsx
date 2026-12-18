import type { ProfileApiCode, ScoreLabelToken } from "@/config/scoring";

type IconProps = {
  className?: string;
  size?: number;
};

/**
 * 5 bentuk ikon berbeda untuk label skor (docs/DESIGN.md §2.2).
 */
export function ScoreShapeIcon({
  icon,
  size = 20,
  className = "",
}: {
  icon: ScoreLabelToken["icon"];
  size?: number;
  className?: string;
}) {
  switch (icon) {
    case "circle-check":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="2.2" />
          <path d="M8 12.5l2.7 2.7L16.5 9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case "triangle-alert":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <path d="M12 3.2L21.2 19.5H2.8L12 3.2Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M12 9.5v4.5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
          <circle cx="12" cy="16.8" r="1.2" fill="currentColor" />
        </svg>
      );

    case "diamond-minus":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <path d="M12 2.5L21.5 12L12 21.5L2.5 12L12 2.5Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M8.5 12h7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case "square-x":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <rect x="3.5" y="3.5" width="17" height="17" rx="2" stroke="currentColor" strokeWidth="2.2" />
          <path d="M8.5 8.5l7 7M15.5 8.5l-7 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case "circle-help":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="2" strokeDasharray="3.5 2.5" />
          <path d="M9.6 9.5a2.5 2.5 0 0 1 4.7 1.1c0 1.4-2.1 1.8-2.3 3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="12" cy="16.8" r="1.2" fill="currentColor" />
        </svg>
      );
  }
}

export function ProfileIcon({
  profile,
  size = 20,
  className = "",
}: {
  profile: ProfileApiCode;
  size?: number;
  className?: string;
}) {
  switch (profile) {
    case "wheelchair":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <circle cx="11" cy="4.5" r="2" fill="currentColor" />
          <path d="M11 8v5.5h5.5l2 4.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14.5 17a4.5 4.5 0 1 1-5.8-5.3" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );

    case "blind":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="12" cy="12" r="2.5" stroke="currentColor" strokeWidth="2" />
          <path d="M4 20L20 4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case "deaf":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <path d="M7 10a5 5 0 0 1 10 0c0 3-2 4-2.5 5.5-.4 1.3-1.2 2.5-2.8 2.5-1.3 0-2.2-.9-2.2-2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M10.5 10a1.8 1.8 0 0 1 3.5.5c0 1.2-1 1.6-1.4 2.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M4 20L20 4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case "elderly":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <circle cx="11" cy="4.5" r="2" fill="currentColor" />
          <path d="M11 8.5l-1.5 5.5L8 20M11 10.5l3 3.5V20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M17.5 11.5a1.5 1.5 0 0 1 1.5 1.5v7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
}

export function SearchIcon({ size = 18, className = "" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2.2" />
      <path d="M16.5 16.5L21 21" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function MapPinIcon({ size = 18, className = "" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M12 2.5C7.9 2.5 4.5 5.9 4.5 10c0 5.1 6.1 9.9 7 10.6a.8.8 0 0 0 1 0c.9-.7 7-5.5 7-10.6 0-4.1-3.4-7.5-7.5-7.5Z"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle cx="12" cy="10" r="2.5" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export function ChevronLeftIcon({ size = 18, className = "" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path d="M15 6l-6 6 6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ChevronRightIcon({ size = 18, className = "" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function HourglassIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path d="M6 3h12M6 21h12M8 3v3.5c0 1.6 1.5 3.1 4 4.5 2.5-1.4 4-2.9 4-4.5V3M8 21v-3.5c0-1.6 1.5-3.1 4-4.5 2.5 1.4 4 2.9 4 4.5V21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CheckIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path d="M5 13l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function XIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function RefreshIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AlertIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path d="M12 3.5L21 19.5H3L12 3.5Z" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" />
      <path d="M12 9.5v4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="12" cy="16.8" r="1.1" fill="currentColor" />
    </svg>
  );
}
