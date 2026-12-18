import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { ChevronLeftIcon } from "@/components/ui";
import { NewPlaceForm } from "@/components/submissions/NewPlaceForm";

export default async function NewPlacePage() {
  const user = await getCurrentUser().catch(() => null);
  if (!user) {
    redirect("/login?callbackUrl=%2Fplaces%2Fnew");
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
      <Link
        href="/map"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2.5 text-base font-bold text-primary hover:bg-primary-tint"
      >
        <ChevronLeftIcon size={18} />
        <span>Kembali ke peta</span>
      </Link>

      <div className="space-y-1.5">
        <h1 className="font-display text-[28px] font-bold leading-tight text-ink">
          Ajukan lokasi baru
        </h1>
        <p className="max-w-prose text-base text-ink-muted">
          Tambahkan fasilitas publik yang belum ada di AksesKu. Pengajuan akan
          diperiksa admin terlebih dahulu sebelum tampil di peta.
        </p>
      </div>

      <NewPlaceForm />
    </div>
  );
}
