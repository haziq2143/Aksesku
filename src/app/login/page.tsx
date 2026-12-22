import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { LoginForm } from "@/components/auth/LoginForm";
import { AuthVisual } from "@/components/auth/AuthVisual";
import Link from "next/link";
import { AksesKuLogo } from "@/components/brand/AksesKuLogo";

type LoginPageProps = {
  searchParams: Promise<{ callbackUrl?: string; registered?: string }>;
};

function sanitizeCallbackUrl(raw?: string): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/map";
  return raw;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const callbackUrl = sanitizeCallbackUrl(params.callbackUrl);
  const justRegistered = params.registered === "1";

  const user = await getCurrentUser().catch(() => null);
  if (user) redirect(callbackUrl);

  return (
    <div className="flex flex-1 items-center justify-center bg-canvas px-4 py-4 sm:px-6 sm:py-10">
      <div className="auth-shell grid w-full max-w-[1040px] gap-4 overflow-hidden rounded-[24px] border border-line bg-surface p-3 shadow-float lg:grid-cols-[0.92fr_1.08fr] lg:gap-0 lg:p-4">
        <div className="order-2 lg:order-1">
          <AuthVisual
            eyebrow="AksesKu kontributor"
            title="Rencanakan kunjungan dengan informasi yang lebih jelas."
            description="Masuk untuk menilai fasilitas, mengajukan lokasi, dan memantau kontribusi yang sudah dikirim."
            profile="wheelchair"
          />
        </div>

        <div className="auth-form-side order-1 flex items-center px-4 py-6 sm:px-10 sm:py-8 lg:order-2 lg:px-16 lg:py-10">
          <div className="w-full">
            <div className="mb-5 flex items-center justify-between gap-3 sm:mb-8">
              <Link
                href="/"
                className="inline-flex min-h-11 items-center gap-2 rounded-control px-1 text-sm font-bold text-ink-muted hover:text-primary"
                aria-label="Kembali ke beranda"
              >
                <span aria-hidden="true" className="text-lg leading-none">
                  ←
                </span>
                Kembali
              </Link>
              <Link
                href="/"
                className="inline-flex min-h-11 items-center gap-2 font-display text-base font-bold text-primary"
              >
                <AksesKuLogo size={32} />
                AksesKu
              </Link>
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              Selamat datang kembali
            </h1>
            <p className="mt-2 text-sm text-ink-muted">
              Masuk untuk melanjutkan kontribusi kamu.
            </p>
            <div className="mt-5 sm:mt-8">
              <LoginForm
                callbackUrl={callbackUrl}
                justRegistered={justRegistered}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
