import Link from "next/link";
import { AksesKuLogo } from "@/components/brand/AksesKuLogo";

type MobileAuthHeaderProps = {
  backHref?: string;
  subtitle: string;
};

/**
 * Header melengkung teal khusus mobile/tablet (< lg) untuk halaman autentikasi
 * (/login dan /register), diselaraskan dengan palet civic AksesKu.
 */
export function MobileAuthHeader({
  backHref = "/",
  subtitle,
}: MobileAuthHeaderProps) {
  return (
    <div className="relative overflow-hidden bg-primary px-4 pb-20 pt-[calc(1rem+env(safe-area-inset-top))] text-white lg:hidden">
      <svg
        aria-hidden="true"
        viewBox="0 0 390 220"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
      >
        <circle cx="332" cy="42" r="54" stroke="#FFFFFF" strokeWidth="1.5" />
        <circle cx="332" cy="42" r="24" fill="#FFFFFF" fillOpacity="0.18" />
        <circle cx="48" cy="146" r="40" stroke="#FFFFFF" strokeWidth="1.5" />
        <path
          d="M-12 108C58 84 102 148 184 126C256 107 308 42 406 68"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M12 44C96 66 144 18 228 38"
          stroke="#FFB703"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="6 8"
        />
      </svg>

      <div className="relative mx-auto max-w-[440px]">
        <Link
          href={backHref}
          className="aksesku-press inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-white/30 bg-white/10 px-3.5 text-sm font-bold text-white backdrop-blur-sm hover:bg-white/20"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M15 6l-6 6 6 6"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>Kembali</span>
        </Link>

        <div className="mt-6 flex flex-col items-center text-center">
          <div className="inline-flex h-16 w-16 items-center justify-center rounded-[20px] bg-surface p-2 shadow-float">
            <AksesKuLogo size={44} />
          </div>
          <p className="mt-3 font-display text-2xl font-bold leading-tight tracking-tight text-white">
            AksesKu
          </p>
          <p className="mt-1 max-w-[260px] text-sm leading-snug text-white/90">
            {subtitle}
          </p>
        </div>
      </div>

      <svg
        aria-hidden="true"
        viewBox="0 0 390 36"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-9 w-full"
      >
        <path
          d="M0 16C84 38 168 38 256 18C312 6 354 6 390 14V36H0V16Z"
          fill="#F5F8F9"
        />
      </svg>
    </div>
  );
}
