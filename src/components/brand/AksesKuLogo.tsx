/**
 * Mark logo resmi AksesKu (selaras dengan public/brand/aksesku-mark.svg).
 * Konsep: pin lokasi geometris dengan jalur tanjak terbuka membentuk huruf "A"
 * dan titik tujuan amber (token --focus).
 */
export function AksesKuLogo({
  size = 36,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect x="0" y="0" width="64" height="64" rx="16" className="fill-primary" />
      <path
        d="M32 10.5c-9.9 0-17.8 7.8-17.8 17.5 0 11.1 13.7 21.8 16.5 23.9a2.1 2.1 0 0 0 2.6 0c2.8-2.1 16.5-12.8 16.5-23.9 0-9.7-7.9-17.5-17.8-17.5Z"
        className="fill-surface"
      />
      <path
        d="M22.2 33.8L34.6 22.8c1.1-.9 2.7-.9 3.7.1"
        className="stroke-primary"
        strokeWidth="4.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21.8 34.2h20.4"
        className="stroke-primary"
        strokeWidth="4.4"
        strokeLinecap="round"
      />
      <path
        d="M35.6 24.4l4.6 9.6"
        className="stroke-primary"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <circle cx="38.2" cy="21.4" r="3.6" className="fill-focus" />
    </svg>
  );
}
