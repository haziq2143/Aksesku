import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { LoginForm } from "@/components/auth/LoginForm";
import { AuthVisual } from "@/components/auth/AuthVisual";
import Link from "next/link";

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
    <div className="flex flex-1 items-center justify-center bg-canvas px-4 py-8 sm:px-6 sm:py-12">
      <div className="auth-shell grid w-full max-w-[1040px] overflow-hidden rounded-[24px] border border-line bg-surface p-3 shadow-float lg:grid-cols-[0.92fr_1.08fr] lg:p-4">
        <AuthVisual
          eyebrow="AksesKu kontributor"
          title="Rencanakan kunjungan dengan informasi yang lebih jelas."
          description="Masuk untuk menilai fasilitas, mengajukan lokasi, dan memantau kontribusi yang sudah dikirim."
          profile="wheelchair"
        />

        <div className="auth-form-side flex items-center px-5 py-10 sm:px-12 lg:px-16">
          <div className="w-full">
            <div className="mb-8 flex items-center justify-between gap-3">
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
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-primary text-sm text-white">
                  A
                </span>
                AksesKu
              </Link>
            </div>
            <h1 className="font-display text-4xl font-bold tracking-tight text-ink">
              Selamat datang kembali
            </h1>
            <p className="mt-2 text-sm text-ink-muted">
              Masuk untuk melanjutkan kontribusi kamu.
            </p>
            <div className="mt-8">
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
