"use client";

import Link from "next/link";
import { useState } from "react";
import {
  approvePlace,
  approveSubmission,
  rejectPlace,
  rejectSubmission,
} from "@/actions/moderation";
import {
  approveIssueReport,
  rejectIssueReport,
  resolveIssueReport,
} from "@/actions/issues";
import type {
  ModerationIssueItem,
  ModerationPlaceItem,
  ModerationQueueData,
  ModerationSubmissionItem,
} from "@/server/moderation/queue";
import {
  AlertIcon,
  Button,
  ChevronRightIcon,
  EmptyState,
  MapPinIcon,
  StatusPill,
  ToastAlert,
} from "@/components/ui";

type TabKey = "submissions" | "places" | "issues";

const ANSWER_LABEL: Record<
  "yes" | "partial" | "no" | "unknown",
  { text: string; className: string }
> = {
  yes: {
    text: "Ya",
    className: "border-score-very bg-score-very-tint text-ink",
  },
  partial: {
    text: "Sebagian",
    className: "border-score-fair bg-score-fair-tint text-ink",
  },
  no: {
    text: "Tidak",
    className: "border-score-hard bg-score-hard-tint text-ink",
  },
  unknown: {
    text: "Tidak tahu",
    className:
      "border-dashed border-score-unavailable bg-score-unavailable-tint text-ink",
  },
};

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

export function ModerationQueueClient({
  initialData,
}: {
  initialData: ModerationQueueData;
}) {
  const [tab, setTab] = useState<TabKey>(
    initialData.submissions.length > 0
      ? "submissions"
      : initialData.places.length > 0
        ? "places"
        : initialData.issues.length > 0
          ? "issues"
          : "submissions"
  );
  const [submissions, setSubmissions] = useState<ModerationSubmissionItem[]>(
    initialData.submissions
  );
  const [places, setPlaces] = useState<ModerationPlaceItem[]>(
    initialData.places
  );
  const [issues, setIssues] = useState<ModerationIssueItem[]>(
    initialData.issues
  );
  const [activeIssues, setActiveIssues] = useState<ModerationIssueItem[]>(
    initialData.active_issues
  );
  const [approvedPlaceCount, setApprovedPlaceCount] = useState(
    initialData.stats.places_approved
  );

  const [selectedSubId, setSelectedSubId] = useState<string | null>(
    initialData.submissions[0]?.id ?? null
  );
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(
    initialData.places[0]?.id ?? null
  );
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(
    initialData.issues[0]?.id ?? null
  );

  const [confirmRejectKey, setConfirmRejectKey] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const activeSubmission =
    submissions.find((s) => s.id === selectedSubId) ?? submissions[0] ?? null;
  const activePlace =
    places.find((p) => p.id === selectedPlaceId) ?? places[0] ?? null;
  const activeIssue =
    issues.find((i) => i.id === selectedIssueId) ?? issues[0] ?? null;

  async function handleSubmissionAction(
    submissionId: string,
    action: "approve" | "reject"
  ) {
    const key = `sub:${submissionId}:${action}`;
    setBusyKey(key);
    setFeedback(null);

    try {
      const result =
        action === "approve"
          ? await approveSubmission({ submissionId })
          : await rejectSubmission({ submissionId });

      if (!result.ok) {
        setFeedback({ tone: "error", text: result.error.message });
        return;
      }

      const nextList = submissions.filter((s) => s.id !== submissionId);
      setSubmissions(nextList);
      setSelectedSubId(nextList[0]?.id ?? null);
      setConfirmRejectKey(null);
      setFeedback({ tone: "success", text: result.message });
    } catch {
      setFeedback({
        tone: "error",
        text: "Terjadi gangguan koneksi saat memproses moderasi.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handlePlaceAction(
    placeId: string,
    action: "approve" | "reject"
  ) {
    const key = `place:${placeId}:${action}`;
    setBusyKey(key);
    setFeedback(null);

    try {
      const result =
        action === "approve"
          ? await approvePlace({ placeId })
          : await rejectPlace({ placeId });

      if (!result.ok) {
        setFeedback({ tone: "error", text: result.error.message });
        return;
      }

      const nextList = places.filter((p) => p.id !== placeId);
      setPlaces(nextList);
      setSelectedPlaceId(nextList[0]?.id ?? null);
      if (action === "approve") {
        setApprovedPlaceCount((c) => c + 1);
      }
      setConfirmRejectKey(null);
      setFeedback({ tone: "success", text: result.message });
    } catch {
      setFeedback({
        tone: "error",
        text: "Terjadi gangguan koneksi saat memproses moderasi lokasi.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleIssueAction(
    issue: ModerationIssueItem,
    action: "approve" | "reject" | "resolve"
  ) {
    const key = `issue:${issue.id}:${action}`;
    setBusyKey(key);
    setFeedback(null);

    try {
      const result =
        action === "approve"
          ? await approveIssueReport({ issueId: issue.id })
          : action === "reject"
            ? await rejectIssueReport({ issueId: issue.id })
            : await resolveIssueReport({ issueId: issue.id });

      if (!result.ok) {
        setFeedback({ tone: "error", text: result.error.message });
        return;
      }

      if (action === "resolve") {
        setActiveIssues((prev) => prev.filter((item) => item.id !== issue.id));
      } else {
        const nextQueue = issues.filter((item) => item.id !== issue.id);
        setIssues(nextQueue);
        setSelectedIssueId(nextQueue[0]?.id ?? null);
        if (action === "approve") {
          setActiveIssues((prev) => [{ ...issue, status: "approved" }, ...prev]);
        }
      }

      setConfirmRejectKey(null);
      setFeedback({ tone: "success", text: result.message });
    } catch {
      setFeedback({
        tone: "error",
        text: "Terjadi gangguan koneksi saat memproses laporan hambatan.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Ringkasan statistik */}
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-card border border-line bg-surface p-4">
          <dt className="text-sm text-ink-muted">Kontribusi menunggu</dt>
          <dd className="mt-1 font-display text-3xl font-bold text-ink tabular-nums">
            {submissions.length}
          </dd>
        </div>
        <div className="rounded-card border border-line bg-surface p-4">
          <dt className="text-sm text-ink-muted">Lokasi menunggu</dt>
          <dd className="mt-1 font-display text-3xl font-bold text-ink tabular-nums">
            {places.length}
          </dd>
        </div>
        <div className="rounded-card border border-line bg-surface p-4">
          <dt className="text-sm text-ink-muted">Hambatan menunggu</dt>
          <dd className="mt-1 font-display text-3xl font-bold text-score-limited tabular-nums">
            {issues.length}
          </dd>
        </div>
        <div className="rounded-card border border-line bg-surface p-4">
          <dt className="text-sm text-ink-muted">Lokasi aktif di peta</dt>
          <dd className="mt-1 font-display text-3xl font-bold text-primary tabular-nums">
            {approvedPlaceCount}
          </dd>
        </div>
      </dl>

      {/* Dashboard Makro Pemda / Admin: Blind Spot & Access Desert Analytics */}
      <section
        aria-labelledby="heading-pemda-blindspot"
        className="space-y-4 rounded-card border border-line bg-surface p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-score-hard">
              Analitik Kebijakan Pemda · Blind Spot &amp; Access Desert
            </p>
            <h2
              id="heading-pemda-blindspot"
              className="font-display text-xl font-bold text-ink"
            >
              Prioritas Kesenjangan Aksesibilitas Wilayah
            </h2>
            <p className="max-w-prose text-sm text-ink-muted">
              Menunjukkan proporsi fasilitas publik yang belum teraudit atau
              masih ber-skor rendah (&lt; 60) sebagai bahan prioritas survei &amp;
              anggaran perbaikan.
            </p>
          </div>
          <Link
            href="/map"
            className="inline-flex min-h-11 items-center rounded-control border-2 border-primary bg-surface px-4 text-sm font-bold text-primary hover:bg-primary-tint"
          >
            Buka Peta Zona Merah →
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-card border border-score-very bg-score-very-tint p-3.5">
            <p className="text-xs font-bold text-ink-muted">Sudah teraudit</p>
            <p className="mt-1 font-display text-2xl font-bold text-ink tabular-nums">
              {initialData.macro_analytics.rated_places.toLocaleString("id-ID")}
            </p>
          </div>
          <div className="rounded-card border border-score-limited bg-score-limited-tint p-3.5">
            <p className="text-xs font-bold text-ink-muted">
              Skor rendah (&lt; 60)
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-ink tabular-nums">
              {initialData.macro_analytics.low_score_places.toLocaleString("id-ID")}
            </p>
          </div>
          <div className="rounded-card border border-dashed border-score-hard bg-score-hard-tint p-3.5">
            <p className="text-xs font-bold text-ink-muted">
              Rasio Blind Spot / Access Desert
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-score-hard tabular-nums">
              {initialData.macro_analytics.blind_spot_percent}%
            </p>
          </div>
        </div>

        {initialData.macro_analytics.category_gaps.length > 0 && (
          <div className="space-y-2.5 pt-1">
            <p className="text-sm font-bold text-ink">
              Kategori paling membutuhkan survei &amp; perbaikan:
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {initialData.macro_analytics.category_gaps.map((gap) => (
                <div
                  key={gap.category_name}
                  className="space-y-1.5 rounded-card border border-line bg-canvas p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-bold text-ink">
                      {gap.category_name}
                    </span>
                    <span className="shrink-0 text-xs font-bold text-score-hard tabular-nums">
                      {gap.blind_spot_percent}% blind spot
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-pill bg-surface ring-1 ring-line">
                    <div
                      className="h-full rounded-pill bg-score-hard"
                      style={{ width: `${gap.blind_spot_percent}%` }}
                    />
                  </div>
                  <p className="text-xs text-ink-muted tabular-nums">
                    {gap.rated.toLocaleString("id-ID")} teraudit dari{" "}
                    {gap.total.toLocaleString("id-ID")} fasilitas
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Pengumuman hasil moderasi (aria-live) */}
      {feedback && (
        <ToastAlert
          tone={feedback.tone}
          title={
            feedback.tone === "success" ? "Moderasi berhasil" : "Moderasi gagal"
          }
          onClose={() => setFeedback(null)}
        >
          {feedback.text}
        </ToastAlert>
      )}

      {/* Layout 2 kolom desktop (antrean kiri + detail kanan) */}
      <div className="grid gap-6 lg:grid-cols-[340px_1fr] lg:items-start">
        {/* Panel kiri: tab + daftar PENDING */}
        <div className="overflow-hidden rounded-card border border-line bg-surface">
          <div
            role="tablist"
            aria-label="Jenis antrean moderasi"
            className="grid grid-cols-3 gap-1 border-b border-line bg-canvas p-1.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "submissions"}
              onClick={() => {
                setTab("submissions");
                setConfirmRejectKey(null);
              }}
              className={`min-h-11 rounded-control px-2 text-xs font-bold transition-colors sm:px-3 sm:text-sm ${
                tab === "submissions"
                  ? "bg-primary text-white"
                  : "text-ink hover:bg-surface"
              }`}
            >
              Kontribusi ({submissions.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "places"}
              onClick={() => {
                setTab("places");
                setConfirmRejectKey(null);
              }}
              className={`min-h-11 rounded-control px-2 text-xs font-bold transition-colors sm:px-3 sm:text-sm ${
                tab === "places"
                  ? "bg-primary text-white"
                  : "text-ink hover:bg-surface"
              }`}
            >
              Lokasi ({places.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "issues"}
              onClick={() => {
                setTab("issues");
                setConfirmRejectKey(null);
              }}
              className={`min-h-11 rounded-control px-2 text-xs font-bold transition-colors sm:px-3 sm:text-sm ${
                tab === "issues"
                  ? "bg-primary text-white"
                  : "text-ink hover:bg-surface"
              }`}
            >
              Hambatan ({issues.length})
            </button>
          </div>

          {tab === "submissions" ? (
            submissions.length === 0 ? (
              <p className="p-6 text-sm text-ink-muted">
                Tidak ada kontribusi checklist yang menunggu moderasi.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {submissions.map((sub) => {
                  const selected = activeSubmission?.id === sub.id;
                  return (
                    <li key={sub.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSubId(sub.id);
                          setConfirmRejectKey(null);
                        }}
                        aria-pressed={selected}
                        className={`flex min-h-16 w-full items-center justify-between gap-2 border-l-4 px-4 py-3 text-left transition-colors ${
                          selected
                            ? "border-l-primary bg-primary-tint"
                            : "border-l-transparent bg-surface hover:bg-canvas"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-display text-base font-bold text-ink">
                            {sub.place.name}
                          </p>
                          <p className="truncate text-[13px] text-ink-muted">
                            {sub.user.name} · {sub.answers.length} jawaban
                          </p>
                          <p className="text-[12px] text-ink-muted">
                            {formatDateTime(sub.created_at)}
                          </p>
                          {sub.ai_audit && (
                            <p
                              className={`mt-0.5 text-[11px] font-bold ${
                                sub.ai_audit.mismatch_flags.length > 0
                                  ? "text-score-hard"
                                  : "text-primary"
                              }`}
                            >
                              {sub.ai_audit.mismatch_flags.length > 0
                                ? `⚠ AI Flag (${sub.ai_audit.mismatch_flags.length})`
                                : `✨ Audit AI cocok ${sub.ai_audit.match_score ?? 100}%`}
                            </p>
                          )}
                        </div>
                        <ChevronRightIcon
                          size={18}
                          className="shrink-0 text-ink-muted"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )
          ) : tab === "places" ? (
            places.length === 0 ? (
              <p className="p-6 text-sm text-ink-muted">
                Tidak ada pengajuan lokasi baru yang menunggu moderasi.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {places.map((place) => {
                  const selected = activePlace?.id === place.id;
                  return (
                    <li key={place.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPlaceId(place.id);
                          setConfirmRejectKey(null);
                        }}
                        aria-pressed={selected}
                        className={`flex min-h-16 w-full items-center justify-between gap-2 border-l-4 px-4 py-3 text-left transition-colors ${
                          selected
                            ? "border-l-primary bg-primary-tint"
                            : "border-l-transparent bg-surface hover:bg-canvas"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-display text-base font-bold text-ink">
                            {place.name}
                          </p>
                          <p className="truncate text-[13px] text-ink-muted">
                            {place.category_name} ·{" "}
                            {place.created_by?.name ?? "Kontributor"}
                          </p>
                          {place.nearby_approved_places.length > 0 && (
                            <p className="mt-0.5 flex items-center gap-1 text-[12px] font-bold text-score-limited">
                              <AlertIcon size={13} />
                              <span>Potensi duplikat dekat lokasi</span>
                            </p>
                          )}
                        </div>
                        <ChevronRightIcon
                          size={18}
                          className="shrink-0 text-ink-muted"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )
          ) : issues.length === 0 ? (
            <p className="p-6 text-sm text-ink-muted">
              Tidak ada laporan hambatan baru yang menunggu moderasi.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {issues.map((issue) => {
                const selected = activeIssue?.id === issue.id;
                return (
                  <li key={issue.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIssueId(issue.id);
                        setConfirmRejectKey(null);
                      }}
                      aria-pressed={selected}
                      className={`flex min-h-16 w-full items-center justify-between gap-2 border-l-4 px-4 py-3 text-left transition-colors ${
                        selected
                          ? "border-l-primary bg-primary-tint"
                          : "border-l-transparent bg-surface hover:bg-canvas"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-display text-base font-bold text-ink">
                          {issue.title}
                        </p>
                        <p className="truncate text-[13px] text-ink-muted">
                          {issue.place.name} · {issue.severity_label}
                        </p>
                        <p className="text-[12px] text-ink-muted">
                          {issue.user.name} · {issue.duration_hours ?? 48} jam
                        </p>
                      </div>
                      <ChevronRightIcon
                        size={18}
                        className="shrink-0 text-ink-muted"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Panel kanan: detail item terpilih */}
        <div>
          {tab === "issues" ? (
            <div className="space-y-6">
              {!activeIssue ? (
                <EmptyState
                  title="Tidak ada laporan hambatan yang menunggu."
                  description="Semua laporan kerusakan fasilitas atau gangguan sementara sudah diperiksa."
                />
              ) : (
                <div className="space-y-5 rounded-card border border-line bg-surface p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                    <div className="space-y-1">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-pill px-2.5 py-0.5 text-xs font-bold text-white ${
                          activeIssue.severity === "critical"
                            ? "bg-score-hard"
                            : "bg-score-limited"
                        }`}
                      >
                        {activeIssue.severity_label}
                      </span>
                      <h2 className="font-display text-2xl font-bold text-ink">
                        {activeIssue.title}
                      </h2>
                      <p className="text-sm text-ink-muted">
                        Lokasi:{" "}
                        <Link
                          href={`/places/${activeIssue.place.id}`}
                          className="font-bold text-primary hover:underline"
                        >
                          {activeIssue.place.name}
                        </Link>{" "}
                        · {activeIssue.category_label} · Durasi{" "}
                        <strong className="text-ink">
                          {activeIssue.duration_hours ?? 48} jam
                        </strong>
                      </p>
                      <p className="text-sm text-ink-muted">
                        Dilaporkan oleh{" "}
                        <strong className="text-ink">
                          {activeIssue.user.name}
                        </strong>{" "}
                        · {formatDateTime(activeIssue.created_at)}
                      </p>
                    </div>
                    <StatusPill status="pending" />
                  </div>

                  <div className="rounded-card border border-line bg-canvas p-4">
                    <p className="text-xs font-bold text-ink-muted">
                      Keterangan lapangan
                    </p>
                    <p className="mt-1 max-w-prose text-base text-ink">
                      {activeIssue.description}
                    </p>
                  </div>

                  {confirmRejectKey === `issue:${activeIssue.id}` ? (
                    <div className="space-y-3 rounded-card border-2 border-score-limited bg-score-limited-tint p-4">
                      <p className="font-bold text-ink">
                        Tolak laporan hambatan ini? Peringatan tidak akan
                        ditampilkan ke publik.
                      </p>
                      <div className="flex flex-wrap gap-2.5">
                        <Button
                          variant="danger-outline"
                          loading={busyKey === `issue:${activeIssue.id}:reject`}
                          loadingLabel="Menolak..."
                          onClick={() =>
                            handleIssueAction(activeIssue, "reject")
                          }
                        >
                          Ya, tolak laporan
                        </Button>
                        <Button
                          variant="secondary"
                          disabled={busyKey !== null}
                          onClick={() => setConfirmRejectKey(null)}
                        >
                          Batal
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
                      <Button
                        variant="danger-outline"
                        disabled={busyKey !== null}
                        onClick={() =>
                          setConfirmRejectKey(`issue:${activeIssue.id}`)
                        }
                      >
                        Tolak
                      </Button>
                      <Button
                        variant="primary"
                        loading={busyKey === `issue:${activeIssue.id}:approve`}
                        loadingLabel="Menyetujui..."
                        disabled={busyKey !== null}
                        onClick={() =>
                          handleIssueAction(activeIssue, "approve")
                        }
                      >
                        Setujui &amp; aktifkan peringatan
                      </Button>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-3 rounded-card border border-line bg-surface p-5">
                <h3 className="font-display text-lg font-bold text-ink">
                  Peringatan sementara aktif saat ini ({activeIssues.length})
                </h3>
                {activeIssues.length === 0 ? (
                  <p className="text-sm text-ink-muted">
                    Belum ada peringatan sementara yang sedang aktif.
                  </p>
                ) : (
                  <ul className="divide-y divide-line overflow-hidden rounded-card border border-line">
                    {activeIssues.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-col gap-3 bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-bold text-ink">
                            {item.title}
                          </p>
                          <p className="text-xs text-ink-muted">
                            {item.place.name} · {item.category_label} ·{" "}
                            {item.severity_label}
                            {item.expires_at &&
                              ` · Berakhir ${formatDateTime(item.expires_at)}`}
                          </p>
                        </div>
                        <Button
                          variant="secondary"
                          loading={busyKey === `issue:${item.id}:resolve`}
                          loadingLabel="Menyelesaikan..."
                          disabled={busyKey !== null}
                          onClick={() => handleIssueAction(item, "resolve")}
                        >
                          Tandai sudah diperbaiki
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : tab === "submissions" ? (
            !activeSubmission ? (
              <EmptyState
                title="Tidak ada yang menunggu moderasi."
                description="Semua kontribusi checklist sudah diperiksa. Kamu dapat mengecek tab Lokasi atau kembali ke peta."
                action={
                  <Link
                    href="/map"
                    className="inline-flex min-h-12 items-center rounded-control border-2 border-primary bg-surface px-5 text-base font-bold text-primary hover:bg-primary-tint"
                  >
                    Kembali ke peta
                  </Link>
                }
              />
            ) : (
              <div className="space-y-5 rounded-card border border-line bg-surface p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm text-ink-muted">
                      <MapPinIcon size={15} className="text-primary" />
                      <span>{activeSubmission.place.category_name}</span>
                    </div>
                    <h2 className="font-display text-2xl font-bold text-ink">
                      <Link
                        href={`/places/${activeSubmission.place.id}`}
                        className="hover:text-primary hover:underline"
                      >
                        {activeSubmission.place.name}
                      </Link>
                    </h2>
                    <p className="text-sm text-ink-muted">
                      Diajukan oleh{" "}
                      <strong className="text-ink">
                        {activeSubmission.user.name}
                      </strong>{" "}
                      · {formatDateTime(activeSubmission.created_at)}
                    </p>
                  </div>
                  <StatusPill status="pending" />
                </div>

                {activeSubmission.ai_audit && (
                  <div
                    className={`space-y-2 rounded-card border-2 p-4 ${
                      activeSubmission.ai_audit.mismatch_flags.length > 0 ||
                      activeSubmission.ai_audit.photo_quality !== "clear"
                        ? "border-score-hard bg-score-hard-tint"
                        : "border-primary bg-primary-tint"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-ink">
                        Moderasi Lapis Pertama · AI Auto-Audit
                      </p>
                      <span className="rounded-pill bg-surface px-2.5 py-0.5 text-xs font-bold text-ink tabular-nums">
                        Kecocokan foto vs jawaban:{" "}
                        {activeSubmission.ai_audit.match_score ?? 100}%
                      </span>
                    </div>
                    <p className="text-sm font-bold text-ink">
                      {activeSubmission.ai_audit.summary}
                    </p>
                    {activeSubmission.ai_audit.mismatch_flags.length > 0 && (
                      <ul className="list-disc space-y-1 pl-5 text-xs font-bold text-score-hard">
                        {activeSubmission.ai_audit.mismatch_flags.map(
                          (flag, idx) => (
                            <li key={idx}>{flag}</li>
                          )
                        )}
                      </ul>
                    )}
                  </div>
                )}

                {activeSubmission.notes && (
                  <div className="rounded-card border border-line bg-canvas p-4">
                    <p className="text-xs font-bold text-ink-muted">
                      Catatan kontributor
                    </p>
                    <p className="mt-1 max-w-prose text-base text-ink">
                      “{activeSubmission.notes}”
                    </p>
                  </div>
                )}

                {/* Daftar jawaban dibandingkan dengan konsensus saat ini */}
                <div className="space-y-2.5">
                  <h3 className="font-display text-lg font-bold text-ink">
                    Jawaban checklist ({activeSubmission.answers.length} item)
                  </h3>
                  <ul className="divide-y divide-line overflow-hidden rounded-card border border-line">
                    {activeSubmission.answers.map((ans) => {
                      const pill = ANSWER_LABEL[ans.value];
                      return (
                        <li
                          key={ans.criterion_code}
                          className="flex flex-col gap-2 bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-ink">
                              <span className="mr-1.5 text-primary">
                                {ans.criterion_code}
                              </span>
                              {ans.criterion_label}
                            </p>
                            <p className="text-[12px] text-ink-muted">
                              {ans.current_consensus === null
                                ? "Konsensus saat ini: belum ada data"
                                : `Konsensus saat ini: ${ans.current_consensus.toFixed(2)} (skala 0–1)`}
                            </p>
                          </div>

                          <span
                            className={`inline-flex shrink-0 items-center rounded-pill border px-3 py-1 text-sm font-bold ${pill.className}`}
                          >
                            {pill.text}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Konfirmasi tolak atau tombol Setujui / Tolak */}
                {confirmRejectKey === `sub:${activeSubmission.id}` ? (
                  <div className="space-y-3 rounded-card border-2 border-score-limited bg-score-limited-tint p-4">
                    <p className="font-bold text-ink">
                      Tolak penilaian ini? Penilaian tidak akan dihitung dalam
                      skor.
                    </p>
                    <div className="flex flex-wrap gap-2.5">
                      <Button
                        variant="danger-outline"
                        loading={busyKey === `sub:${activeSubmission.id}:reject`}
                        loadingLabel="Menolak..."
                        onClick={() =>
                          handleSubmissionAction(activeSubmission.id, "reject")
                        }
                      >
                        Ya, tolak penilaian
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={busyKey !== null}
                        onClick={() => setConfirmRejectKey(null)}
                      >
                        Batal
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
                    <Button
                      variant="danger-outline"
                      disabled={busyKey !== null}
                      onClick={() =>
                        setConfirmRejectKey(`sub:${activeSubmission.id}`)
                      }
                    >
                      Tolak
                    </Button>
                    <Button
                      variant="primary"
                      loading={busyKey === `sub:${activeSubmission.id}:approve`}
                      loadingLabel="Menyetujui & menghitung skor..."
                      disabled={busyKey !== null}
                      onClick={() =>
                        handleSubmissionAction(activeSubmission.id, "approve")
                      }
                    >
                      Setujui &amp; perbarui skor
                    </Button>
                  </div>
                )}
              </div>
            )
          ) : !activePlace ? (
            <EmptyState
              title="Tidak ada pengajuan lokasi yang menunggu."
              description="Semua pengajuan fasilitas publik sudah selesai diperiksa."
              action={
                <Link
                  href="/map"
                  className="inline-flex min-h-12 items-center rounded-control border-2 border-primary bg-surface px-5 text-base font-bold text-primary hover:bg-primary-tint"
                >
                  Kembali ke peta
                </Link>
              }
            />
          ) : (
            <div className="space-y-5 rounded-card border border-line bg-surface p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                <div className="space-y-1">
                  <span className="text-sm font-bold text-primary">
                    {activePlace.category_name}
                  </span>
                  <h2 className="font-display text-2xl font-bold text-ink">
                    {activePlace.name}
                  </h2>
                  <p className="text-sm text-ink-muted">
                    Diajukan oleh{" "}
                    <strong className="text-ink">
                      {activePlace.created_by?.name ?? "Kontributor"}
                    </strong>{" "}
                    · {formatDateTime(activePlace.created_at)}
                  </p>
                </div>
                <StatusPill status="pending" />
              </div>

              {activePlace.nearby_approved_places.length > 0 && (
                <ToastAlert
                  tone="error"
                  title="Peringatan potensi lokasi duplikat (< 100 m)"
                >
                  <p>
                    Sudah ada lokasi aktif yang sangat dekat dengan koordinat
                    pengajuan ini:
                  </p>
                  <ul className="mt-1.5 list-disc pl-5 text-sm font-bold">
                    {activePlace.nearby_approved_places.map((near) => (
                      <li key={near.id}>
                        {near.name} ({near.distance_meters} meter)
                      </li>
                    ))}
                  </ul>
                </ToastAlert>
              )}

              <dl className="grid gap-4 rounded-card border border-line bg-canvas p-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-bold text-ink-muted">Alamat</dt>
                  <dd className="mt-0.5 text-base text-ink">
                    {activePlace.address || "Tidak diisi"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-bold text-ink-muted">
                    Koordinat (lat, lng)
                  </dt>
                  <dd className="mt-0.5 text-base font-bold text-ink tabular-nums">
                    {activePlace.lat.toFixed(6)}, {activePlace.lng.toFixed(6)}
                  </dd>
                </div>
              </dl>

              <p className="text-sm text-ink-muted">
                Lokasi yang disetujui akan langsung tampil di peta dengan status{" "}
                <strong className="text-ink">Data belum tersedia</strong> sampai
                ada penilaian checklist yang disetujui.
              </p>

              {confirmRejectKey === `place:${activePlace.id}` ? (
                <div className="space-y-3 rounded-card border-2 border-score-limited bg-score-limited-tint p-4">
                  <p className="font-bold text-ink">
                    Tolak pengajuan lokasi ini? Lokasi tidak akan tampil di peta
                    publik.
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    <Button
                      variant="danger-outline"
                      loading={busyKey === `place:${activePlace.id}:reject`}
                      loadingLabel="Menolak..."
                      onClick={() =>
                        handlePlaceAction(activePlace.id, "reject")
                      }
                    >
                      Ya, tolak lokasi
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={busyKey !== null}
                      onClick={() => setConfirmRejectKey(null)}
                    >
                      Batal
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
                  <Button
                    variant="danger-outline"
                    disabled={busyKey !== null}
                    onClick={() =>
                      setConfirmRejectKey(`place:${activePlace.id}`)
                    }
                  >
                    Tolak
                  </Button>
                  <Button
                    variant="primary"
                    loading={busyKey === `place:${activePlace.id}:approve`}
                    loadingLabel="Menyetujui lokasi..."
                    disabled={busyKey !== null}
                    onClick={() => handlePlaceAction(activePlace.id, "approve")}
                  >
                    Setujui lokasi
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
