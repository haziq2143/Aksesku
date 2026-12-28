import { EmptyState, LinkButton } from "@/components/ui";
import { PageShell } from "@/components/layout/PageShell";

export default function NotFound() {
  return (
    <PageShell width="reading">
      <div className="py-10">
        <EmptyState
          title="Halaman atau lokasi tidak ditemukan"
          description="Tautan yang kamu buka mungkin salah, sudah dihapus, atau lokasi tersebut belum disetujui admin untuk tampil ke publik."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <LinkButton href="/map">Kembali ke peta</LinkButton>
              <LinkButton href="/" variant="secondary">
                Ke beranda
              </LinkButton>
            </div>
          }
        />
      </div>
    </PageShell>
  );
}
