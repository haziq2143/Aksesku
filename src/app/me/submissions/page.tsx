import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { getMySubmissions } from "@/server/submissions/queries";
import {
  ChevronRightIcon,
  EmptyState,
  LinkButton,
  MapPinIcon,
  StatusPill,
} from "@/components/ui";
import { PageHeader, PageShell } from "@/components/layout/PageShell";

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default async function MySubmissionsPage() {
  const user = await getCurrentUser().catch(() => null);
  if (!user) {
    redirect("/login?callbackUrl=%2Fme%2Fsubmissions");
  }

  const { submissions, proposedPlaces, issueReports } = await getMySubmissions();

  return (
    <PageShell width="list">
      <PageHeader
        title="Kontribusi saya"
        description="Pantau status moderasi penilaian checklist dan pengajuan lokasi yang pernah kamu kirim."
        actions={
          <>
            <LinkButton href="/places/new" variant="secondary">
              Ajukan lokasi baru
            </LinkButton>
            <LinkButton href="/map">Buka peta</LinkButton>
          </>
        }
      />

      {/* Bagian 1: Penilaian checklist */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-ink">
            Penilaian checklist ({submissions.length})
          </h2>
        </div>

        {submissions.length === 0 ? (
          <EmptyState
            title="Belum ada penilaian checklist"
            description="Pilih fasilitas di peta lalu kirim checklist 17 kriteria untuk mulai membantu pengguna lain."
            action={
              <LinkButton href="/map">Cari fasilitas di peta</LinkButton>
            }
          />
        ) : (
          <ul className="space-y-3">
            {submissions.map((sub) => (
              <li
                key={sub.id}
                className="rounded-card border border-line bg-surface p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <MapPinIcon size={16} className="shrink-0 text-primary" />
                      <Link
                        href={`/places/${sub.place.id}`}
                        className="inline-flex min-h-11 min-w-0 items-center truncate font-display text-lg font-bold text-ink hover:text-primary hover:underline"
                      >
                        {sub.place.name}
                      </Link>
                    </div>
                    <p className="text-sm text-ink-muted">
                      {sub.place.category_name} · {sub.answers_count} jawaban ·{" "}
                      {formatDateTime(sub.created_at)}
                    </p>
                    {sub.notes && (
                      <p className="mt-2 max-w-prose rounded-control bg-canvas px-3 py-2 text-sm text-ink">
                        “{sub.notes}”
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                    <StatusPill status={sub.status} />
                    {sub.status === "superseded" ? (
                      <Link
                        href={`/places/${sub.place.id}`}
                        className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-ink-muted hover:text-primary hover:underline"
                      >
                        <span>Lihat tempat</span>
                        <ChevronRightIcon size={15} />
                      </Link>
                    ) : (
                      <Link
                        href={`/places/${sub.place.id}/contribute`}
                        className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-primary hover:underline"
                      >
                        <span>Perbarui penilaian</span>
                        <ChevronRightIcon size={15} />
                      </Link>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Bagian 2: Pengajuan lokasi baru */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-ink">
          Pengajuan lokasi baru ({proposedPlaces.length})
        </h2>

        {proposedPlaces.length === 0 ? (
          <EmptyState
            title="Belum ada pengajuan lokasi baru"
            description="Jika ada fasilitas publik yang belum tercatat di peta, kamu dapat mengajukannya untuk diperiksa admin."
            action={
              <LinkButton href="/places/new" variant="secondary">
                Ajukan lokasi baru
              </LinkButton>
            }
          />
        ) : (
          <ul className="space-y-3">
            {proposedPlaces.map((place) => (
              <li
                key={place.id}
                className="rounded-card border border-line bg-surface p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    {place.status === "approved" ? (
                      <div className="flex items-center gap-2">
                        <MapPinIcon size={16} className="shrink-0 text-primary" />
                        <Link
                          href={`/places/${place.id}`}
                          className="inline-flex min-h-11 min-w-0 items-center font-display text-lg font-bold text-ink hover:text-primary hover:underline"
                        >
                          {place.name}
                        </Link>
                      </div>
                    ) : (
                      <p className="font-display text-lg font-bold text-ink">
                        {place.name}
                      </p>
                    )}
                    <p className="text-sm text-ink-muted">
                      {place.category_name} · {formatDateTime(place.created_at)}
                    </p>
                    {place.address && (
                      <p className="text-sm text-ink-muted">{place.address}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                    <StatusPill status={place.status} />
                    {place.status === "approved" && (
                      <Link
                        href={`/places/${place.id}`}
                        className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-primary hover:underline"
                      >
                        <span>Lihat lokasi</span>
                        <ChevronRightIcon size={15} />
                      </Link>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Bagian 3: Laporan hambatan sementara */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-ink">
          Laporan hambatan sementara ({issueReports.length})
        </h2>

        {issueReports.length === 0 ? (
          <EmptyState
            title="Belum ada laporan hambatan sementara"
            description="Laporkan gangguan fasilitas seperti lift mati, ubin pemandu terputus, atau trotoar dibongkar langsung dari halaman detail lokasi."
            action={
              <LinkButton href="/map" variant="secondary">
                Jelajahi fasilitas
              </LinkButton>
            }
          />
        ) : (
          <ul className="space-y-3">
            {issueReports.map((issue) => (
              <li
                key={issue.id}
                className="rounded-card border border-line bg-surface p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <Link
                      href={`/places/${issue.place.id}`}
                      className="inline-flex min-h-11 min-w-0 items-center font-display text-lg font-bold text-ink hover:text-primary hover:underline"
                    >
                      {issue.title}
                    </Link>
                    <p className="text-sm text-ink-muted">
                      {issue.place.name} · {issue.category_label} ·{" "}
                      {issue.severity_label} · {formatDateTime(issue.created_at)}
                    </p>
                    {issue.expires_at && (
                      <p className="text-xs text-ink-muted">
                        Berlaku s.d. {formatDateTime(issue.expires_at)}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0">
                    <StatusPill status={issue.status} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </PageShell>
  );
}
