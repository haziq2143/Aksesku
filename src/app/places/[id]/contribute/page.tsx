import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/server/auth";
import { ChevronLeftIcon } from "@/components/ui";
import { ChecklistForm } from "@/components/submissions/ChecklistForm";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function ContributePage({ params }: PageProps) {
  const { id } = await params;

  const user = await getCurrentUser().catch(() => null);
  if (!user) {
    redirect(`/login?callbackUrl=${encodeURIComponent(`/places/${id}/contribute`)}`);
  }

  const place = await prisma.place.findUnique({
    where: { id },
    select: { name: true },
  });

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
      <Link
        href={`/places/${id}`}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2.5 text-base font-bold text-primary hover:bg-primary-tint"
      >
        <ChevronLeftIcon size={18} />
        <span>Kembali ke detail tempat</span>
      </Link>

      <div className="space-y-1.5">
        <h1 className="font-display text-[28px] font-bold leading-tight text-ink">
          Nilai aksesibilitas{place?.name ? `: ${place.name}` : " fasilitas"}
        </h1>
        <p className="max-w-prose text-base text-ink-muted">
          Unggah foto fasilitas untuk isi otomatis dengan AI, atau isi checklist
          langsung berdasarkan pengamatan di lokasi.
        </p>
      </div>

      <ChecklistForm placeId={id} placeName={place?.name ?? "Fasilitas Publik"} />
    </div>
  );
}
