import { MapPinIcon, ProfileIcon } from "@/components/ui";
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
    <div className="auth-panel relative flex min-h-[520px] overflow-hidden rounded-[24px] bg-primary p-7 text-white sm:p-10 lg:min-h-[620px]">
      <div
        aria-hidden="true"
        className="absolute -right-20 -top-20 h-72 w-72 rounded-full border-[48px] border-white/10"
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-primary-hover/55"
      />

      <div className="relative z-10 flex max-w-md flex-col">
        <p className="auth-content auth-delay-1 text-xs font-bold uppercase tracking-[0.18em] text-focus">
          {eyebrow}
        </p>
        <h2 className="auth-content auth-delay-2 mt-4 font-display text-4xl font-bold leading-[1.02] tracking-tight sm:text-5xl">
          {title}
        </h2>
        <p className="auth-content auth-delay-3 mt-4 max-w-sm text-sm leading-7 text-white/78 sm:text-base">
          {description}
        </p>

        <div className="auth-content auth-delay-4 mt-auto pt-10">
          <div className="auth-illustration relative mx-auto h-64 max-w-[370px]">
            <div className="auth-platform absolute bottom-0 left-1/2 h-44 w-[300px] -translate-x-1/2 rounded-t-[30px] bg-white/12 backdrop-blur-sm" />
            <div className="auth-map-card absolute bottom-11 left-1/2 h-28 w-[250px] -translate-x-1/2 rounded-[18px] border border-white/25 bg-primary-hover/70 shadow-float">
              <div className="absolute left-1/2 top-6 flex h-16 w-16 -translate-x-1/2 items-center justify-center rounded-full border-4 border-white/25 bg-surface text-primary">
                <ProfileIcon profile={profile} size={30} />
              </div>
              <div className="absolute bottom-3 left-5 right-5 flex items-center justify-between text-xs">
                <span className="font-bold">AksesKu</span>
                <span className="inline-flex items-center gap-1 text-white/75">
                  <MapPinIcon size={13} />
                  Fasilitas publik
                </span>
              </div>
            </div>
            <div className="auth-pin absolute bottom-0 left-12 h-16 w-16 rounded-[18px] border border-white/20 bg-focus text-ink">
              <div className="flex h-full items-center justify-center">
                <MapPinIcon size={27} />
              </div>
            </div>
            <div className="auth-status absolute bottom-8 right-8 h-14 w-14 rounded-full border-4 border-white/30 bg-score-very" />
          </div>
        </div>
      </div>
    </div>
  );
}
