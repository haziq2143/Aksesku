import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/server/auth";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { AuthVisual } from "@/components/auth/AuthVisual";
import { MobileAuthHeader } from "@/components/auth/MobileAuthHeader";
import { AksesKuLogo } from "@/components/brand/AksesKuLogo";
import { BackLink } from "@/components/layout/PageShell";

type RegisterPageProps = {
  searchParams: Promise<{ callbackUrl?: string }>;
};

function sanitizeCallbackUrl(raw?: string): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/map";
  return raw;
}

export default async function RegisterPage({
  searchParams,
}: RegisterPageProps) {
  const params = await searchParams;
  const callbackUrl = sanitizeCallbackUrl(params.callbackUrl);

  const user = await getCurrentUser().catch(() => null);
  if (user) redirect(callbackUrl);

  return (
    <div className="flex flex-1 flex-col bg-canvas lg:items-center lg:justify-center lg:px-6 lg:py-10">
      <div className="auth-shell flex flex-1 flex-col lg:w-full lg:max-w-[1040px] lg:flex-none lg:grid lg:grid-cols-[1.08fr_0.92fr] lg:overflow-hidden lg:rounded-card lg:border lg:border-line lg:bg-surface lg:p-4">
        {/* Header melengkung khusus mobile/tablet (< lg) */}
        <MobileAuthHeader subtitle="Satu penilaian membantu banyak orang mengakses ruang publik." />

        {/* Satu instance form untuk semua ukuran layar (bebas duplikat ID/label) */}
        <div className="auth-form-side relative z-10 mx-auto -mt-12 w-full max-w-[440px] flex-1 px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] lg:order-1 lg:m-0 lg:flex lg:max-w-none lg:items-center lg:px-16 lg:py-10">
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
                Buat akun kontributor
              </h1>
              <p className="mt-1.5 text-sm leading-normal text-ink-muted lg:mt-2 lg:text-base">
                Bantu orang lain merencanakan kunjungan yang lebih mudah.
              </p>
              <div className="mt-6">
                <RegisterForm callbackUrl={callbackUrl} />
              </div>
            </div>

            <p className="mx-auto mt-5 max-w-[320px] text-center text-xs leading-relaxed text-ink-muted lg:hidden">
              Setiap penilaian diperiksa terlebih dahulu agar informasi aksesibilitas tetap dapat dipercaya.
            </p>
          </div>
        </div>

        {/* Visual samping khusus desktop (>= lg) */}
        <div className="hidden lg:order-2 lg:block">
          <AuthVisual
            eyebrow="Kontribusi berdampak"
            title="Satu penilaian bisa membantu banyak orang."
            description="Setiap penilaian diperiksa terlebih dahulu agar informasi aksesibilitas tetap dapat dipercaya."
            profile="blind"
          />
        </div>
      </div>
    </div>
  );
}
