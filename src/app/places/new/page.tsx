import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { BackLink, PageHeader, PageShell } from "@/components/layout/PageShell";
import { NewPlaceForm } from "@/components/submissions/NewPlaceForm";

export default async function NewPlacePage() {
  const user = await getCurrentUser().catch(() => null);
  if (!user) {
    redirect("/login?callbackUrl=%2Fplaces%2Fnew");
  }

  return (
    <PageShell width="form">
      <BackLink href="/map">Kembali ke peta</BackLink>

      <PageHeader
        title="Ajukan lokasi baru"
        description="Tambahkan fasilitas publik yang belum ada di AksesKu. Pengajuan akan diperiksa admin terlebih dahulu sebelum tampil di peta."
      />

      <NewPlaceForm />
    </PageShell>
  );
}
