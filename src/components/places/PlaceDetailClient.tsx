"use client";

import { useState } from "react";
import {
  PROFILES,
  getScoreLabel,
  toDisplayScore,
  type ProfileApiCode,
  type ScoreLabelKey,
} from "@/config/scoring";
import type { PlaceDetailData } from "@/server/places/detail-mapper";
import type { MyPendingIssueDto } from "@/server/places/detail";
import {
  CategoryBar,
  DataQualityNote,
  LinkButton,
  ProfileSwitcher,
  ScoreBadge,
  ScoreShapeIcon,
  StatusPill,
} from "@/components/ui";
import { CategoryIcon } from "@/components/map/CategoryIcon";
import {
  getCategoryIconColor,
  getCategoryIconTint,
} from "@/components/map/category-icons";
import { BackLink, PageShell } from "@/components/layout/PageShell";
import { ReadAloudButton } from "@/components/a11y/ReadAloudButton";
import { IssueReportForm } from "./IssueReportForm";
import { ImpactSimulatorAndReportCard } from "./ImpactSimulatorAndReportCard";

const HERO_TINT_BY_KEY: Record<ScoreLabelKey, string> = {
  very_accessible: "bg-score-very-tint border-score-very",
  fairly_accessible: "bg-score-fair-tint border-score-fair",
  limited: "bg-score-limited-tint border-score-limited",
  hard_to_access: "bg-score-hard-tint border-score-hard",
  unavailable: "bg-score-unavailable-tint border-score-unavailable border-dashed",
};

const HERO_BADGE_BG: Record<ScoreLabelKey, string> = {
  very_accessible: "bg-score-very",
  fairly_accessible: "bg-score-fair",
  limited: "bg-score-limited",
  hard_to_access: "bg-score-hard",
  unavailable: "bg-score-unavailable",
};

const PLACE_SOURCE_LABEL: Record<PlaceDetailData["place"]["source"], string> = {
  seed: "Data contoh (seed)",
  osm: "OpenStreetMap (impor OSM)",
  field: "Kontribusi lapangan",
};

export function PlaceDetailClient({
  data,
  isSignedIn = false,
  myPendingIssues = [],
}: {
  data: PlaceDetailData;
  isSignedIn?: boolean;
  myPendingIssues?: MyPendingIssueDto[];
}) {
  const [profile, setProfile] = useState<ProfileApiCode>(data.profile);

  function handleProfileChange(nextProfile: ProfileApiCode) {
    setProfile(nextProfile);
    const params = new URLSearchParams(window.location.search);
    params.set("profile", nextProfile);
    const queryString = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${queryString ? `?${queryString}` : ""}${window.location.hash}`
    );
  }

  const activeAllScore = data.all_scores.find((s) => s.profile === profile);
  const activeScore = activeAllScore?.total ?? null;
  const activeBaseScore = activeAllScore?.base_total ?? null;
  const token = getScoreLabel(activeScore);
  const activeCategories =
    data.category_scores_by_profile[profile] ?? data.category_scores;
  const activeProfileName =
    PROFILES.find((p) => p.apiCode === profile)?.name ?? "Kursi roda";

  const completenessPercent = Math.round(data.score.completeness * 100);
  const categorySpoken = activeCategories
    .map((cat) =>
      cat.score === null
        ? `${cat.name}: belum ada data`
        : `${cat.name}: skor ${Math.round(cat.score)}, ${cat.answered_count} dari ${cat.total_count} item terjawab`
    )
    .join(". ");
  const problemsSpoken =
    data.problem_items.length === 0
      ? "Tidak ada hambatan permanen yang dilaporkan."
      : `Yang perlu diperhatikan: ${data.problem_items
          .map(
            (item) =>
              `${item.label}, status ${
                item.severity === "no" ? "tidak tersedia" : "tersedia sebagian"
              }`
          )
          .join("; ")}.`;
  const activeIssuesSpoken =
    data.active_issues.length === 0
      ? ""
      : ` Peringatan hambatan sementara aktif (${data.active_issues.length} laporan, penalti ${data.score.issue_penalty} poin): ${data.active_issues
          .map(
            (issue) =>
              `${issue.severity_label}, ${issue.category_label}: ${issue.title}. ${issue.description}`
          )
          .join(" ")}`;

  const fullSpokenReport =
    activeScore === null
      ? `${data.place.name}, kategori ${data.place.category.name}${
          data.place.address ? `, beralamat di ${data.place.address}` : ""
        }. Untuk profil ${activeProfileName.toLowerCase()}, data penilaian belum tersedia.${activeIssuesSpoken} Skor AksesKu berasal dari penilaian kontributor dan bukan sertifikasi resmi.`
      : `${data.place.name}, kategori ${data.place.category.name}${
          data.place.address ? `, beralamat di ${data.place.address}` : ""
        }. Untuk profil ${activeProfileName.toLowerCase()}, skor efektif saat ini ${Math.round(
          activeScore
        )} dari 100, ${token.label}. Berdasarkan ${
          data.score.contributor_count
        } kontributor dan ${completenessPercent} persen item terisi.${
          data.score.data_limited ? " Perhatian, data masih terbatas." : ""
        }${activeIssuesSpoken} Rincian per kategori: ${categorySpoken}. ${problemsSpoken} Skor ini bukan sertifikasi resmi.`;

  return (
    <PageShell>
      {/* Bar navigasi kembali */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href={`/map?profile=${profile}`}>Kembali ke peta</BackLink>

        {data.place.status !== "approved" && (
          <div className="flex items-center gap-2">
            <StatusPill status={data.place.status} />
            <span className="text-sm text-ink-muted">
              Lokasi ini belum tampil di peta publik.
            </span>
          </div>
        )}
      </div>

      {/* Layout 2 kolom desktop (320px sticky kiri + rincian kanan) */}
      <div className="grid gap-6 lg:grid-cols-[320px_1fr] lg:items-start">
        {/* Kolom kiri: ringkasan dan skor profil */}
        <aside className="space-y-4 lg:sticky lg:top-[calc(var(--header-height-desktop)+16px)]">
          <div className="space-y-4 rounded-card border border-line bg-surface p-5">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-canvas px-2.5 py-0.5 text-xs font-bold text-ink-muted">
                <span
                  aria-hidden="true"
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: getCategoryIconTint(data.place.category.slug),
                    color: getCategoryIconColor(data.place.category.slug),
                  }}
                >
                  <CategoryIcon slug={data.place.category.slug} size={12} />
                </span>
                <span>{data.place.category.name}</span>
              </span>
              <h1 className="font-display text-2xl font-bold leading-tight text-ink">
                {data.place.name}
              </h1>
              {data.place.address && (
                <p className="text-sm text-ink-muted">{data.place.address}</p>
              )}
              <p className="text-xs text-ink-muted tabular-nums">
                Koordinat: {data.place.lat.toFixed(5)},{" "}
                {data.place.lng.toFixed(5)}
              </p>
              <p className="text-xs text-ink-muted">
                Sumber data:{" "}
                <span className="font-bold text-ink">
                  {PLACE_SOURCE_LABEL[data.place.source]}
                </span>
              </p>
            </div>

            {/* Skor profil aktif */}
            <div
              aria-live="polite"
              className={`rounded-card border-2 p-4 ${HERO_TINT_BY_KEY[token.label_key]}`}
            >
              <p className="mb-3 text-sm font-bold text-ink">
                Profil: {activeProfileName}
              </p>
              <div className="flex items-center gap-4">
                <div
                  className={`flex h-24 w-24 shrink-0 flex-col items-center justify-center gap-0.5 rounded-card text-white ${HERO_BADGE_BG[token.label_key]}`}
                >
                  <ScoreShapeIcon icon={token.icon} size={20} />
                  <span className="font-display text-score font-bold leading-none tabular-nums">
                    {toDisplayScore(activeScore) ?? "—"}
                  </span>
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="font-display text-xl font-bold leading-tight text-ink">
                    {token.label}
                  </p>
                  <p className="text-sm text-ink">
                    {activeScore === null
                      ? "Belum ada checklist disetujui"
                      : `Dari skala 100 untuk ${activeProfileName.toLowerCase()}`}
                  </p>
                </div>
              </div>
              {data.score.issue_penalty > 0 && activeBaseScore !== null && (
                <p className="mt-3 rounded-control border border-score-limited bg-surface px-3 py-2 text-xs font-bold text-ink">
                  Penalti hambatan sementara aktif: -{data.score.issue_penalty}{" "}
                  poin (skor dasar {toDisplayScore(activeBaseScore)})
                </p>
              )}
            </div>

            <DataQualityNote
              scoreAvailable={activeScore !== null}
              contributorCount={data.score.contributor_count}
              completeness={data.score.completeness}
              lastUpdated={data.score.last_updated}
              dataLimited={data.score.data_limited}
            />

            <ReadAloudButton
              text={fullSpokenReport}
              label={`Bacakan rincian (${activeProfileName})`}
              className="w-full"
            />

            <p className="border-t border-line pt-3 text-xs leading-relaxed text-ink-muted">
              Skor ini dari penilaian kontributor dan sudah dimoderasi. Ini bukan
              sertifikasi resmi.
            </p>

            <div className="space-y-2.5">
              {data.place.status === "approved" && (
                <LinkButton
                  href={`/places/${data.place.id}/contribute`}
                  data-voice-action="contribute"
                  className="w-full"
                >
                  Tambah penilaian
                </LinkButton>
              )}
              {data.place.status === "approved" && (
                <LinkButton
                  href={`/route?profile=${profile}&add=${data.place.id}`}
                  variant="secondary"
                  data-voice-action="add_to_route"
                  className="w-full"
                >
                  Tambah ke rencana rute
                </LinkButton>
              )}
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${data.place.lat},${data.place.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                data-voice-action="open_google_maps"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-control border border-line-strong bg-canvas px-4 text-sm font-bold text-ink hover:bg-surface"
              >
                Buka arah di Google Maps
              </a>
            </div>
          </div>
        </aside>

        {/* KOLOM KANAN: Pemilih Profil, Skor 4 Profil, Batang A–F, & Item Bermasalah */}
        <div className="space-y-6">
          {/* Pemilih profil + ringkasan 4 profil */}
          <section className="space-y-4 rounded-card border border-line bg-surface p-5">
            <ProfileSwitcher value={profile} onChange={handleProfileChange} />

            <div className="border-t border-line pt-4">
              <h2 className="mb-3 font-display text-lg font-bold text-ink">
                Perbandingan skor semua profil
              </h2>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {data.all_scores.map((item) => {
                  const selected = item.profile === profile;
                  return (
                    <button
                      key={item.profile}
                      type="button"
                      onClick={() => handleProfileChange(item.profile)}
                      aria-pressed={selected}
                      className={`flex flex-col items-start gap-2 rounded-card border-2 p-3 text-left transition-colors ${
                        selected
                          ? "border-primary bg-primary-tint"
                          : "border-line bg-canvas hover:bg-surface"
                      }`}
                    >
                      <span className="text-sm font-bold text-ink">
                        {item.profile_name}
                      </span>
                      <ScoreBadge
                        score={item.total}
                        variant="tint"
                        size="sm"
                        showNumber={true}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Peringatan hambatan sementara aktif & formulir laporan */}
          <section
            aria-labelledby="heading-active-issues"
            className="space-y-4 rounded-card border border-line bg-surface p-5"
          >
            <div className="space-y-1">
              <h2
                id="heading-active-issues"
                className="font-display text-xl font-bold text-ink"
              >
                Peringatan hambatan sementara ({data.active_issues.length})
              </h2>
              <p className="text-sm text-ink-muted">
                Laporan gangguan aktual (24–72 jam) yang sudah diverifikasi admin,
                menyesuaikan skor sementara, dan otomatis dibacakan oleh Mode Suara.
              </p>
            </div>

            {data.active_issues.length === 0 ? (
              <p className="rounded-card border border-line bg-canvas p-4 text-sm text-ink-muted">
                Tidak ada laporan hambatan sementara yang aktif saat ini.
              </p>
            ) : (
              <ul className="space-y-3">
                {data.active_issues.map((issue) => {
                  const isCritical = issue.severity === "critical";
                  return (
                    <li
                      key={issue.id}
                      className={`rounded-card border-2 p-4 ${
                        isCritical
                          ? "border-score-hard bg-score-hard-tint"
                          : "border-score-limited bg-score-limited-tint"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-pill px-2.5 py-0.5 text-xs font-bold text-white ${
                            isCritical ? "bg-score-hard" : "bg-score-limited"
                          }`}
                        >
                          <ScoreShapeIcon
                            icon={isCritical ? "square-x" : "triangle-alert"}
                            size={13}
                          />
                          <span>{issue.severity_label}</span>
                        </span>
                        <span className="text-xs font-bold text-ink-muted">
                          {issue.category_label}
                        </span>
                      </div>

                      <h3 className="mt-2 font-display text-base font-bold text-ink">
                        {issue.title}
                      </h3>
                      <p className="mt-1 max-w-prose text-sm leading-relaxed text-ink">
                        {issue.description}
                      </p>
                      {issue.photo_url && (
                        <div className="mt-3 overflow-hidden rounded-control border border-line bg-surface">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={issue.photo_url}
                            alt={`Bukti foto: ${issue.title}`}
                            className="max-h-64 w-full object-contain"
                          />
                        </div>
                      )}
                      <p className="mt-2 text-xs text-ink-muted">
                        Dilaporkan{" "}
                        {new Intl.DateTimeFormat("id-ID", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        }).format(new Date(issue.created_at))}
                        {issue.expires_at &&
                          ` · Berlaku s.d. ${new Intl.DateTimeFormat("id-ID", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          }).format(new Date(issue.expires_at))}`}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}

            {myPendingIssues.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-ink">
                    Laporan kamu yang menunggu verifikasi ({myPendingIssues.length})
                  </p>
                  <LinkButton href="/me/submissions" variant="secondary">
                    Lihat di Kontribusi saya
                  </LinkButton>
                </div>
                <ul className="space-y-2.5">
                  {myPendingIssues.map((issue) => (
                    <li
                      key={issue.id}
                      className="rounded-card border border-dashed border-line-strong bg-canvas p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StatusPill status="pending" />
                        <span className="text-xs font-bold text-ink-muted">
                          {issue.category_label} · {issue.severity_label}
                        </span>
                      </div>
                      <h3 className="mt-2 font-display text-base font-bold text-ink">
                        {issue.title}
                      </h3>
                      <p className="mt-1 max-w-prose text-sm text-ink-muted">
                        {issue.description}
                      </p>
                      {issue.photo_url && (
                        <div className="mt-3 overflow-hidden rounded-control border border-line bg-surface">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={issue.photo_url}
                            alt={`Bukti foto laporan: ${issue.title}`}
                            className="max-h-56 w-full object-contain"
                          />
                        </div>
                      )}
                      <p className="mt-2 text-xs text-ink-muted">
                        Hanya terlihat oleh kamu sampai diverifikasi admin —
                        belum memotong skor resmi.
                        {issue.duration_hours !== null &&
                          ` Aktif ${issue.duration_hours} jam setelah disetujui.`}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {data.place.status === "approved" && (
              <IssueReportForm
                placeId={data.place.id}
                placeName={data.place.name}
                isSignedIn={isSignedIn}
              />
            )}
          </section>

          {/* Simulator Perbaikan & Generate Laporan PDF */}
          <ImpactSimulatorAndReportCard data={data} activeProfile={profile} />

          {/* Skor per kategori A-F dengan kelengkapan per kategori */}
          <section className="space-y-4 rounded-card border border-line bg-surface p-5">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-ink">
                Skor per kategori (A–F)
              </h2>
              <p className="text-sm text-ink-muted">
                Rincian 6 aspek aksesibilitas beserta jumlah item yang sudah
                terjawab pada tiap kategori untuk profil{" "}
                <strong className="text-ink">
                  {activeProfileName.toLowerCase()}
                </strong>
                .
              </p>
            </div>
            <div className="space-y-4">
              {activeCategories.map((cat) => (
                <CategoryBar
                  key={cat.code}
                  code={cat.code}
                  name={cat.name}
                  score={cat.score}
                  answeredCount={cat.answered_count}
                  totalCount={cat.total_count}
                />
              ))}
            </div>
          </section>

          {/* Yang perlu diperhatikan */}
          <section className="space-y-4 rounded-card border border-line bg-surface p-5">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-ink">
                Yang perlu diperhatikan
              </h2>
              <p className="text-sm text-ink-muted">
                Item checklist yang berdasarkan konsensus kontributor belum
                terpenuhi penuh.
                {data.score.data_limited &&
                  " Perhatikan bahwa data lokasi ini masih terbatas."}
              </p>
            </div>

            {data.problem_items.length === 0 ? (
              <p className="rounded-card border border-line bg-canvas p-4 text-sm text-ink-muted">
                {activeScore === null
                  ? "Belum ada data checklist yang disetujui untuk lokasi ini."
                  : "Tidak ada hambatan yang dilaporkan dari item yang sudah dinilai."}
              </p>
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-card border border-line">
                {data.problem_items.map((item) => {
                  const isNo = item.severity === "no";
                  return (
                    <li
                      key={item.code}
                      className="flex items-start gap-3 bg-surface p-4"
                    >
                      <span
                        className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-control text-white ${
                          isNo ? "bg-score-hard" : "bg-score-limited"
                        }`}
                      >
                        <ScoreShapeIcon
                          icon={isNo ? "square-x" : "diamond-minus"}
                          size={15}
                        />
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-base font-bold text-ink">
                          <span className="mr-1.5 text-primary">
                            {item.code}
                          </span>
                          {item.label}
                        </p>
                        <p className="text-sm font-bold text-ink-muted">
                          {isNo
                            ? "Tidak tersedia"
                            : "Tersedia sebagian / perlu perhatian"}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </PageShell>
  );
}
