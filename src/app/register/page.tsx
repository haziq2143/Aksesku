import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { AuthVisual } from "@/components/auth/AuthVisual";
import Link from "next/link";
import { AksesKuLogo } from "@/components/brand/AksesKuLogo";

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
    <div className="flex flex-1 items-center justify-center bg-canvas px-4 py-4 sm:px-6 sm:py-10">
      <div className="auth-shell grid w-full max-w-[1040px] gap-4 overflow-hidden rounded-[24px] border border-line bg-surface p-3 shadow-float lg:grid-cols-[1.08fr_0.92fr] lg:gap-0 lg:p-4">
        <div className="auth-form-side order-1 flex items-center px-4 py-6 sm:px-10 sm:py-8 lg:order-1 lg:px-16 lg:py-10">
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
              Buat akun kontributor
            </h1>
            <p className="mt-2 text-sm text-ink-muted">
              Bantu orang lain merencanakan kunjungan yang lebih mudah.
            </p>
            <div className="mt-5 sm:mt-7">
              <RegisterForm callbackUrl={callbackUrl} />
            </div>
          </div>
        </div>

        <div className="order-2 lg:order-2">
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
