import Link from "next/link";
import { EmptyState, StatusPill } from "@/components/ui";

export default function AdminModerationPage() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-5 py-10 sm:px-8 lg:py-14">
      <div className="flex flex-wrap items-end justify-between gap-5 rounded-[26px] bg-[#17352c] px-6 py-8 text-white sm:px-9">
        <div className="space-y-1">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#a9d3c1]">
            Panel admin
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold leading-tight">
            Antrean moderasi
          </h1>
          <p className="mt-2 max-w-2xl text-base text-white/75">
            Periksa kontribusi checklist dan pengajuan lokasi sebelum
            memengaruhi skor publik.
          </p>
        </div>
        <StatusPill status="pending" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="space-y-3 rounded-card border border-line bg-surface p-4">
          <div className="grid grid-cols-2 gap-1 rounded-card border border-line bg-canvas p-1">
            <button
              type="button"
              aria-current="page"
              className="min-h-11 rounded-control bg-primary px-3 text-sm font-bold text-white"
            >
              Kontribusi (0)
            </button>
            <button
              type="button"
              className="min-h-11 rounded-control px-3 text-sm font-bold text-ink hover:bg-surface"
            >
              Lokasi (0)
            </button>
          </div>
          <p className="py-6 text-center text-sm text-ink-muted">
            Tidak ada yang menunggu moderasi.
          </p>
        </div>

        <EmptyState
          title="Antrean moderasi siap dihubungkan"
          description="Daftar submission dan lokasi berstatus PENDING dari getModerationQueue() beserta tombol Setujui/Tolak akan diaktifkan pada tahap moderasi admin."
          action={
            <Link
              href="/map"
              className="inline-flex min-h-12 items-center rounded-control border-2 border-primary bg-surface px-5 text-base font-bold text-primary hover:bg-primary-tint"
            >
              Kembali ke peta
            </Link>
          }
        />
      </div>
    </div>
  );
}
