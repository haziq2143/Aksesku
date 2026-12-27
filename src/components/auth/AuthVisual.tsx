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
    <div className="auth-panel relative flex min-h-0 overflow-hidden rounded-card border border-primary bg-primary p-6 text-white sm:p-8 lg:min-h-[600px] lg:p-10">
      <div className="relative z-10 flex w-full max-w-md flex-col">
        <p className="auth-content text-xs font-bold text-white/90">{eyebrow}</p>
        <h2 className="auth-content mt-3 font-display text-2xl font-bold leading-tight">
          {title}
        </h2>
        <p className="auth-content mt-3 max-w-sm text-base leading-7 text-white/90">
          {description}
        </p>

        <div className="auth-content mt-auto pt-8 lg:pt-10">
          <div className="auth-illustration relative mx-auto flex h-56 w-full max-w-[340px] items-end justify-center sm:h-64">
            <div className="auth-platform absolute bottom-0 h-32 w-[min(100%,292px)] rounded-t-card bg-surface/10" />
            <div className="auth-map-card absolute bottom-14 h-28 w-[min(92%,256px)] rounded-card border border-surface/25 bg-primary-hover shadow-float">
              <div className="absolute left-1/2 top-4 flex h-14 w-14 -translate-x-1/2 items-center justify-center rounded-card border-2 border-surface/30 bg-surface text-primary">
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
              className="auth-pin absolute bottom-2 left-5 flex h-12 w-12 items-center justify-center rounded-card border border-surface/25 bg-focus text-ink"
            >
              <MapPinIcon size={22} />
            </div>
            <div
              aria-hidden="true"
              className="auth-status absolute bottom-2 right-5 flex h-12 w-12 items-center justify-center rounded-pill border-2 border-surface bg-score-very text-white"
            >
              <CheckIcon size={20} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
