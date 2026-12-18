import Link from "next/link";
import { ChevronLeftIcon, EmptyState } from "@/components/ui";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function ContributePage({ params }: PageProps) {
  const { id } = await params;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
      <Link
        href={`/places/${id}`}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2.5 text-base font-bold text-primary hover:bg-primary-tint"
      >
        <ChevronLeftIcon size={18} />
        <span>Kembali ke detail tempat</span>
      </Link>

      <div className="space-y-3 rounded-card border border-line bg-surface p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="font-display text-[26px] font-bold leading-tight text-ink">
            Nilai aksesibilitas fasilitas
          </h1>
          <span className="rounded-pill bg-primary-tint px-3 py-1 text-sm font-bold text-primary">
            0 dari 17 terisi
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-pill bg-canvas ring-1 ring-line">
          <div className="h-full w-0 rounded-pill bg-primary" />
        </div>
        <p className="max-w-prose text-sm text-ink-muted">
          Target waktu pengisian sekitar 3 menit. Pilih{" "}
          <strong className="text-ink">Tidak tahu</strong> bila kamu tidak
          sempat memeriksa suatu bagian — mengosongkan lebih baik daripada
          menebak.
        </p>
      </div>

      <EmptyState
        title="Form checklist 17 item siap dihubungkan"
        description={`Form checklist kategori A–F untuk lokasi ${id} akan membaca kriteria dari /api/criteria dan mengirim lewat Server Action submitChecklist pada branch form kontribusi.`}
      />
    </div>
  );
}
