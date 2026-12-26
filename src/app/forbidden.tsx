import { LinkButton } from "@/components/ui";
import { PageShell } from "@/components/layout/PageShell";

export default function Forbidden() {
  return (
    <PageShell width="form">
      <div className="flex flex-col items-start gap-3 rounded-card border border-dashed border-line-strong bg-surface p-6 text-left">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold leading-tight text-ink">
            Halaman ini hanya untuk admin.
          </h1>
          <p className="max-w-prose text-base text-ink-muted">
            Akun kamu tidak memiliki hak akses moderasi. Kembali ke peta untuk
            melihat atau menilai fasilitas publik.
          </p>
        </div>
        <LinkButton href="/map">Kembali ke peta</LinkButton>
      </div>
    </PageShell>
  );
}
