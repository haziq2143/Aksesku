"use client";

import { useMemo, useState } from "react";
import { PROFILES, toDisplayScore, type ProfileApiCode } from "@/config/scoring";
import { runAccessibilitySimulation } from "@/lib/impact-simulator";
import { generateAccessibilityReportPdf } from "@/lib/pdf-report";
import type { PlaceDetailData } from "@/server/places/detail-mapper";
import { Button, ScoreBadge, TextField, ToastAlert } from "@/components/ui";

export function ImpactSimulatorAndReportCard({
  data,
  activeProfile,
}: {
  data: PlaceDetailData;
  activeProfile: ProfileApiCode;
}) {
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [recipientName, setRecipientName] = useState("");
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  const simulation = useMemo(
    () =>
      runAccessibilitySimulation({
        itemConsensus: data.item_consensus,
        simulatedFixedCodes: selectedCodes,
        activeProfile,
        issuePenalty: data.score.issue_penalty,
      }),
    [data.item_consensus, data.score.issue_penalty, selectedCodes, activeProfile]
  );

  const activeProfileName =
    PROFILES.find((p) => p.apiCode === activeProfile)?.name ?? "Kursi roda";

  function toggleCode(code: string) {
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  }

  function handleSelectTopThree() {
    const topThree = simulation.candidates.slice(0, 3).map((c) => c.code);
    setSelectedCodes(topThree);
  }

  function handleGeneratePdf() {
    generateAccessibilityReportPdf({
      data,
      simulatedFixedCodes: selectedCodes,
      recipientName,
    });
    setPdfNotice(
      "Laporan Aksesibilitas & Draf Surat Rekomendasi (PDF) berhasil dibuat dan diunduh."
    );
  }

  return (
    <section
      aria-labelledby="heading-report-simulator"
      className="space-y-4 rounded-card border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Alat Advokasi &amp; Simulasi Pengelola
          </p>
          <h2
            id="heading-report-simulator"
            className="font-display text-xl font-bold text-ink"
          >
            Simulator Dampak &amp; Laporan Aksesibilitas (PDF)
          </h2>
          <p className="max-w-prose text-sm text-ink-muted">
            Simulasikan perbaikan item yang masih kurang dan unduh ringkasan
            skor + draf surat rekomendasi resmi untuk pengelola atau dinas
            terkait.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            data-voice-action="simulate"
            onClick={() => setSimulatorOpen((v) => !v)}
          >
            {simulatorOpen ? "Tutup simulator" : "Simulasikan perbaikan"}
          </Button>
          <Button
            type="button"
            variant="primary"
            data-voice-action="export_pdf"
            onClick={handleGeneratePdf}
          >
            Generate Laporan Aksesibilitas (PDF)
          </Button>
        </div>
      </div>

      {pdfNotice && (
        <ToastAlert
          tone="success"
          title="PDF siap dikirim"
          onClose={() => setPdfNotice(null)}
        >
          {pdfNotice}
        </ToastAlert>
      )}

      {simulatorOpen && (
        <div className="space-y-4 rounded-card border border-line-strong bg-canvas p-4 sm:p-5">
          {/* Proyeksi real-time */}
          <div
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-line bg-surface p-4"
          >
            <div className="space-y-1">
              <p className="text-xs font-bold text-ink-muted">
                Proyeksi skor ({activeProfileName})
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-ink-muted">
                    Saat ini
                  </span>
                  <ScoreBadge
                    score={simulation.activeSummary.currentScore}
                    variant="tint"
                    size="sm"
                    showNumber={true}
                  />
                </div>
                <span aria-hidden="true" className="text-lg font-bold text-ink-muted">
                  →
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-primary">
                    Simulasi
                  </span>
                  <ScoreBadge
                    score={simulation.activeSummary.simulatedScore}
                    variant="solid"
                    size="md"
                    showNumber={true}
                  />
                </div>
                {simulation.activeSummary.delta !== null &&
                  simulation.activeSummary.delta > 0 && (
                    <span className="rounded-pill bg-score-very-tint px-3 py-1 text-sm font-bold text-score-very tabular-nums">
                      +{Math.round(simulation.activeSummary.delta)} poin
                    </span>
                  )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={handleSelectTopThree}
                disabled={simulation.candidates.length === 0}
              >
                Pilih 3 prioritas utama
              </Button>
              {selectedCodes.length > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setSelectedCodes([])}
                >
                  Reset ({selectedCodes.length})
                </Button>
              )}
            </div>
          </div>

          {/* Ringkasan 4 profil sebelum -> sesudah */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {simulation.profiles.map((prof) => (
              <div
                key={prof.profile}
                className="rounded-card border border-line bg-surface p-3"
              >
                <p className="text-xs font-bold text-ink-muted">
                  {prof.profileName}
                </p>
                <p className="mt-1 font-display text-lg font-bold text-ink tabular-nums">
                  {toDisplayScore(prof.currentScore) ?? "—"} →{" "}
                  <span className="text-primary">
                    {toDisplayScore(prof.simulatedScore) ?? "—"}
                  </span>
                </p>
                <p className="text-xs font-bold text-score-very tabular-nums">
                  {prof.delta !== null && prof.delta > 0
                    ? `Naik +${Math.round(prof.delta)}`
                    : "Belum berubah"}
                </p>
              </div>
            ))}
          </div>

          {/* Daftar item yang bisa dicentang untuk disimulasikan */}
          <div className="space-y-2">
            <p className="text-sm font-bold text-ink">
              Centang item yang direncanakan untuk diperbaiki / dilengkapi:
            </p>
            {simulation.candidates.length === 0 ? (
              <p className="rounded-card border border-line bg-surface p-3 text-sm text-ink-muted">
                Semua 17 kriteria sudah terpenuhi penuh untuk lokasi ini!
              </p>
            ) : (
              <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {simulation.candidates.map((item) => {
                  const checked = selectedCodes.includes(item.code);
                  return (
                    <li key={item.code}>
                      <label
                        className={`flex cursor-pointer items-start justify-between gap-3 rounded-card border-2 p-3 transition-colors ${
                          checked
                            ? "border-primary bg-primary-tint"
                            : "border-line bg-surface hover:bg-canvas"
                        }`}
                      >
                        <span className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCode(item.code)}
                            className="mt-1 h-4 w-4 accent-primary"
                          />
                          <span className="space-y-0.5">
                            <span className="block text-sm font-bold text-ink">
                              <span className="mr-1.5 text-primary">
                                {item.code}
                              </span>
                              {item.label}
                            </span>
                            <span className="block text-xs text-ink-muted">
                              {item.categoryName} · Status:{" "}
                              <strong className="text-ink">
                                {item.currentStatusLabel}
                              </strong>
                            </span>
                          </span>
                        </span>

                        {item.estimatedGainForActiveProfile > 0 && (
                          <span className="shrink-0 rounded-pill bg-score-very-tint px-2.5 py-0.5 text-xs font-bold text-score-very tabular-nums">
                            +{item.estimatedGainForActiveProfile} poin
                          </span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <TextField
            id="pdf-recipient"
            label="Tujuan surat rekomendasi PDF (opsional)"
            placeholder={`Pengelola ${data.place.name} / Dinas Sosial Setempat`}
            value={recipientName}
            onChange={(e) => setRecipientName(e.target.value)}
            helpText="Otomatis masuk ke bagian atas draf surat saat PDF diunduh."
          />
        </div>
      )}
    </section>
  );
}
