import { PlaceStatus } from "@prisma/client";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/server/auth";
import { BackLink, PageHeader, PageShell } from "@/components/layout/PageShell";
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
    select: { name: true, status: true },
  });

  if (!place || place.status !== PlaceStatus.APPROVED) {
    notFound();
  }

  return (
    <PageShell width="reading">
      <BackLink href={`/places/${id}`}>Kembali ke detail tempat</BackLink>

      <PageHeader
        title={`Nilai aksesibilitas: ${place.name}`}
        description="Unggah foto fasilitas untuk isi otomatis dengan AI, atau isi checklist langsung berdasarkan pengamatan di lokasi."
      />

      <ChecklistForm placeId={id} placeName={place.name} />
    </PageShell>
  );
}
