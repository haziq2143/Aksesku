import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/server/auth";
import { LoginForm } from "@/components/auth/LoginForm";
import { AuthVisual } from "@/components/auth/AuthVisual";
import { MobileAuthHeader } from "@/components/auth/MobileAuthHeader";
import { AksesKuLogo } from "@/components/brand/AksesKuLogo";
import { BackLink } from "@/components/layout/PageShell";

export const dynamic = "force-dynamic";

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

  const hideDemoLogin = process.env.HIDE_DEMO_LOGIN === "1";
  const demoEmail =
    process.env.ADMIN_EMAIL?.trim() ||
    process.env.SEED_ADMIN_EMAIL?.trim() ||
    process.env.DEMO_ADMIN_EMAIL?.trim() ||
    "admin12@gmail.com";
  const demoPassword =
    process.env.ADMIN_PASSWORD?.trim() ||
    process.env.SEED_ADMIN_PASSWORD?.trim() ||
    process.env.DEMO_ADMIN_PASSWORD?.trim() ||
    "aksesku#1";
  const demoAdmin =
    !hideDemoLogin && demoEmail && demoPassword
      ? { email: demoEmail, password: demoPassword }
      : null;

  return (
    <div className="flex flex-1 flex-col bg-canvas lg:items-center lg:justify-center lg:px-6 lg:py-10">
      <div className="auth-shell flex flex-1 flex-col lg:w-full lg:max-w-[1040px] lg:flex-none lg:grid lg:grid-cols-[0.92fr_1.08fr] lg:overflow-hidden lg:rounded-card lg:border lg:border-line lg:bg-surface lg:p-4">
        {/* Header melengkung khusus mobile/tablet (< lg) */}
        <MobileAuthHeader subtitle="Peta aksesibilitas fasilitas publik berbasis kontributor." />

        {/* Visual samping khusus desktop (>= lg) */}
        <div className="hidden lg:order-1 lg:block">
          <AuthVisual
            eyebrow="AksesKu kontributor"
            title="Rencanakan kunjungan dengan informasi yang lebih jelas."
            description="Masuk untuk menilai fasilitas, mengajukan lokasi, dan memantau kontribusi yang sudah dikirim."
            profile="wheelchair"
          />
        </div>

        {/* Satu instance form untuk semua ukuran layar (bebas duplikat ID/label) */}
        <div className="auth-form-side relative z-10 mx-auto -mt-12 w-full max-w-[440px] flex-1 px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] lg:order-2 lg:m-0 lg:flex lg:max-w-none lg:items-center lg:px-16 lg:py-10">
          <div className="w-full">
            <div className="rounded-[24px] border border-line/70 bg-surface p-6 shadow-float sm:p-7 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
              <div className="mb-8 hidden items-center justify-between gap-3 lg:flex">
                <BackLink href="/">Kembali</BackLink>
                <Link
                  href="/"
                  className="inline-flex min-h-11 items-center gap-2 rounded-control px-2 font-display text-base font-bold text-primary"
                >
                  <AksesKuLogo size={32} />
                  AksesKu
                </Link>
              </div>
              <h1 className="font-display text-2xl font-bold leading-tight text-ink">
                Masuk ke akun
              </h1>
              <p className="mt-1.5 text-sm leading-normal text-ink-muted lg:mt-2 lg:text-base">
                Masuk untuk menilai fasilitas, mengajukan lokasi baru, dan memantau kontribusi kamu.
              </p>
              <div className="mt-6">
                <LoginForm
                  callbackUrl={callbackUrl}
                  justRegistered={justRegistered}
                  demoAdmin={demoAdmin}
                />
              </div>
            </div>

            <p className="mx-auto mt-5 max-w-[320px] text-center text-xs leading-relaxed text-ink-muted lg:hidden">
              Setiap penilaian diperiksa terlebih dahulu sebelum memengaruhi skor aksesibilitas publik.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
