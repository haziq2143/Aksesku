import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { getModerationQueue } from "@/server/moderation/queue";
import { EmptyState } from "@/components/ui";
import { ModerationQueueClient } from "@/components/admin/ModerationQueueClient";

export default async function AdminModerationPage() {
  const user = await getCurrentUser().catch(() => null);

  if (!user) {
    redirect("/login?callbackUrl=%2Fadmin");
  }

  if (user.role !== "ADMIN") {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-12 sm:px-6">
        <EmptyState
          title="Halaman ini hanya untuk admin."
          description="Akun kamu tidak memiliki hak akses moderasi. Kembali ke peta untuk melihat atau menilai fasilitas publik."
          action={
            <Link
              href="/map"
              className="inline-flex min-h-12 items-center rounded-control bg-primary px-5 text-base font-bold text-white hover:bg-primary-hover"
            >
              Kembali ke peta
            </Link>
          }
        />
      </div>
    );
  }

  const queueData = await getModerationQueue();

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
      <div className="space-y-1 border-b border-line pb-4">
        <h1 className="font-display text-[28px] font-bold leading-tight text-ink">
          Antrean moderasi
        </h1>
        <p className="max-w-prose text-base text-ink-muted">
          Periksa kontribusi checklist dan pengajuan lokasi baru. Menyetujui
          kontribusi akan otomatis menghitung ulang skor keempat profil di
          server.
        </p>
      </div>

      <ModerationQueueClient initialData={queueData} />
    </div>
  );
}
