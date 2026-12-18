import Link from "next/link";
import { EmptyState, StatusPill } from "@/components/ui";

export default function MySubmissionsPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 lg:py-14">
      <div className="overflow-hidden rounded-[26px] bg-[#17352c] px-6 py-8 text-white sm:px-9 sm:py-10">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#a9d3c1]">
          Riwayat akun
        </p>
        <h1 className="mt-3 font-display text-4xl font-bold tracking-tight">
          Kontribusi saya
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-7 text-white/75">
          Pantau status moderasi penilaian yang pernah kamu kirim. Penilaian
          baru memengaruhi skor publik setelah disetujui admin.
        </p>
      </div>

      <div className="mt-6 flex flex-wrap gap-2 rounded-card border border-line bg-surface p-4 shadow-sm">
        <StatusPill status="pending" />
        <StatusPill status="approved" />
        <StatusPill status="rejected" />
        <StatusPill status="superseded" />
      </div>

      <div className="mt-6">
        <EmptyState
          title="Belum ada riwayat kontribusi"
          description="Pilih fasilitas di peta lalu kirim penilaian checklist untuk mulai berkontribusi."
          action={
            <Link
              href="/map"
              className="inline-flex min-h-12 items-center rounded-control bg-primary px-5 text-base font-bold text-white hover:bg-primary-hover"
            >
              Buka peta fasilitas
            </Link>
          }
        />
      </div>
    </div>
  );
}
