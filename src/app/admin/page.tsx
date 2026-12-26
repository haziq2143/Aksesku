import { forbidden, redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { getModerationQueue } from "@/server/moderation/queue";
import { ModerationQueueClient } from "@/components/admin/ModerationQueueClient";
import { PageHeader, PageShell } from "@/components/layout/PageShell";

export default async function AdminModerationPage() {
  const user = await getCurrentUser().catch(() => null);

  if (!user) {
    redirect("/login?callbackUrl=%2Fadmin");
  }

  if (user.role !== "ADMIN") {
    forbidden();
  }

  const queueData = await getModerationQueue();

  return (
    <PageShell>
      <PageHeader
        title="Antrean moderasi"
        description="Periksa kontribusi checklist dan pengajuan lokasi baru. Menyetujui kontribusi akan otomatis menghitung ulang skor keempat profil di server."
      />
      <ModerationQueueClient initialData={queueData} />
    </PageShell>
  );
}
