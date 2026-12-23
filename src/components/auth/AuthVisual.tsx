import { CheckIcon, MapPinIcon, ProfileIcon } from "@/components/ui";
import type { ProfileApiCode } from "@/config/scoring";

export function AuthVisual({
  eyebrow,
  title,
  description,
  profile,
}: {
  eyebrow: string;
  title: string;
  description: string;
  profile: ProfileApiCode;
}) {
  return (
    <div className="auth-panel relative flex min-h-0 overflow-hidden rounded-[24px] bg-primary p-6 text-white sm:p-8 lg:min-h-[620px] lg:p-10">
      <div
        aria-hidden="true"
        className="absolute -right-20 -top-20 h-72 w-72 rounded-full border-[48px] border-white/10"
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-primary-hover/55"
      />

      <div className="relative z-10 flex w-full max-w-md flex-col">
        <p className="auth-content text-xs font-bold uppercase tracking-[0.18em] text-score-fair-tint">
          {eyebrow}
        </p>
        <h2 className="auth-content mt-4 font-display text-3xl font-bold leading-[1.04] tracking-tight sm:text-4xl lg:text-5xl">
          {title}
        </h2>
        <p className="auth-content mt-4 max-w-sm text-sm leading-7 text-white/90 sm:text-base">
          {description}
        </p>

        <div className="auth-content mt-auto pt-8 lg:pt-10">
          <div className="auth-illustration relative mx-auto h-56 w-full max-w-[340px] sm:h-64">
            <div className="auth-platform absolute bottom-0 left-1/2 h-40 w-[min(100%,300px)] -translate-x-1/2 rounded-t-[30px] bg-white/12 backdrop-blur-sm" />
            <div className="auth-map-card absolute bottom-16 left-1/2 h-28 w-[min(92%,256px)] -translate-x-1/2 rounded-[18px] border border-white/25 bg-primary-hover/85 shadow-float">
              <div className="absolute left-1/2 top-4 flex h-14 w-14 -translate-x-1/2 items-center justify-center rounded-full border-4 border-white/25 bg-surface text-primary">
                <ProfileIcon profile={profile} size={28} />
              </div>
              <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-white">AksesKu</span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap text-white/90">
                  <MapPinIcon size={13} />
                  Fasilitas publik
                </span>
              </div>
            </div>
            <div
              aria-hidden="true"
              className="auth-pin absolute bottom-2 left-5 flex h-12 w-12 items-center justify-center rounded-[14px] border border-white/20 bg-focus text-ink"
            >
              <MapPinIcon size={22} />
            </div>
            <div
              aria-hidden="true"
              className="auth-status absolute bottom-2 right-5 flex h-12 w-12 items-center justify-center rounded-full border-4 border-white/30 bg-score-very text-white"
            >
              <CheckIcon size={20} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
