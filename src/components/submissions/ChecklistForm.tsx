"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  CRITERIA,
  CRITERION_CATEGORIES,
  type AnswerApiValue,
} from "@/config/scoring";
import { submitChecklist } from "@/actions/submissions";
import { createIssueReport } from "@/actions/issues";
import type { IssueCategoryApiCode, IssueSeverityApiCode } from "@/config/issues";
import { scrollToTopRespectingMotion } from "@/lib/scroll";
import {
  Button,
  ChecklistItem,
  StatusPill,
  TextareaField,
  ToastAlert,
} from "@/components/ui";

type ChecklistFormProps = {
  placeId: string;
  placeName?: string;
};

type AiAuditState = {
  photoQuality: "clear" | "blurry" | "irrelevant";
  qualityReason: string;
  authenticityWarning: string | null;
  hazard: {
    detected: boolean;
    severity: IssueSeverityApiCode;
    category: IssueCategoryApiCode;
    title: string;
    description: string;
  } | null;
  detectedSummary: string;
  suggestions: Array<{
    code: string;
    value: AnswerApiValue;
    confidence: number;
    reason: string;
  }>;
  modelUsed: string;
};

const QUALITY_BADGE: Record<
  AiAuditState["photoQuality"],
  { label: string; className: string }
> = {
  clear: {
    label: "Foto jelas & relevan",
    className: "border-score-very bg-score-very-tint text-ink",
  },
  blurry: {
    label: "Foto buram / gelap",
    className: "border-score-fair bg-score-fair-tint text-ink",
  },
  irrelevant: {
    label: "Foto tidak relevan",
    className: "border-score-hard bg-score-hard-tint text-ink",
  },
};

async function compressPhotoForAudit(file: File): Promise<File> {
  if (typeof window === "undefined" || file.size < 450 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      try {
        const maxDim = 1024;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              resolve(file);
              return;
            }
            resolve(
              new File([blob], "audit-photo.jpg", { type: "image/jpeg" })
            );
          },
          "image/jpeg",
          0.82
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

export function ChecklistForm({
  placeId,
  placeName = "Fasilitas Publik",
}: ChecklistFormProps) {
  const [answers, setAnswers] = useState<Record<string, AnswerApiValue>>({});
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [submittedInfo, setSubmittedInfo] = useState<{
    submissionId: string;
    message: string;
    supersededCount: number;
  } | null>(null);

  // State AI Auto-Audit (Gemini Vision)
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiAudit, setAiAudit] = useState<AiAuditState | null>(null);
  const [reportingHazard, setReportingHazard] = useState(false);
  const [hazardFeedback, setHazardFeedback] = useState<string | null>(null);

  const groupedCriteria = useMemo(
    () =>
      CRITERION_CATEGORIES.map((category) => ({
        ...category,
        items: CRITERIA.filter((c) => c.categoryCode === category.code),
      })),
    []
  );

  const aiSuggestionByCode = useMemo(() => {
    const map = new Map<
      string,
      { value: AnswerApiValue; reason: string; confidence: number }
    >();
    if (aiAudit) {
      for (const s of aiAudit.suggestions) {
        map.set(s.code, {
          value: s.value,
          reason: s.reason,
          confidence: s.confidence,
        });
      }
    }
    return map;
  }, [aiAudit]);

  const answeredCount = Object.keys(answers).length;
  const totalCount = CRITERIA.length;
  const progressPercent = Math.round((answeredCount / totalCount) * 100);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setAiError(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    if (!file) {
      setSelectedFile(null);
      setPreviewUrl(null);
      return;
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function handleAnalyzePhoto() {
    if (!selectedFile) {
      setAiError("Pilih foto fasilitas terlebih dahulu sebelum analisis AI.");
      return;
    }

    setAnalyzingAi(true);
    setAiError(null);

    try {
      const preparedFile = await compressPhotoForAudit(selectedFile);
      const formData = new FormData();
      formData.append("image", preparedFile);
      formData.append("placeName", placeName);

      const response = await fetch("/api/ai/audit-photo", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as {
        data?: AiAuditState;
        error?: { message?: string };
      };

      if (!response.ok || !payload.data) {
        setAiError(
          payload.error?.message ??
            "Gagal menganalisis foto. Silakan isi checklist secara manual."
        );
        return;
      }

      const result = payload.data;
      setAiAudit(result);

      if (result.photoQuality !== "irrelevant" && result.suggestions.length > 0) {
        setAnswers((prev) => {
          const next = { ...prev };
          for (const suggestion of result.suggestions) {
            if (suggestion.value !== "unknown") {
              next[suggestion.code] = suggestion.value;
            }
          }
          return next;
        });
      }
    } catch {
      setAiError(
        "Gangguan jaringan saat menghubungi layanan AI. Isi checklist secara manual di bawah."
      );
    } finally {
      setAnalyzingAi(false);
    }
  }

  function handleAnswerChange(code: string, value: AnswerApiValue) {
    setAnswers((prev) => ({ ...prev, [code]: value }));
    if (fieldErrors[`answers.${code}`] || fieldErrors.answers) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[`answers.${code}`];
        delete next.answers;
        return next;
      });
    }
  }

  async function handleReportAiHazard() {
    if (!aiAudit?.hazard) return;
    setReportingHazard(true);
    setHazardFeedback(null);
    try {
      const res = await createIssueReport({
        placeId,
        category: aiAudit.hazard.category,
        severity: aiAudit.hazard.severity,
        isTemporary: true,
        durationHours: 72,
        title: aiAudit.hazard.title.length >= 5
          ? aiAudit.hazard.title
          : `Bahaya di ${placeName}`,
        description:
          aiAudit.hazard.description.length >= 10
            ? aiAudit.hazard.description
            : aiAudit.detectedSummary,
      });
      if (res.ok) {
        setHazardFeedback(
          "Peringatan bahaya terkirim ke moderasi admin agar pengguna lain diperingatkan."
        );
      } else {
        setHazardFeedback(res.error.message);
      }
    } catch {
      setHazardFeedback("Gagal mengirim peringatan bahaya.");
    } finally {
      setReportingHazard(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const hasNonUnknown = Object.values(answers).some((v) => v !== "unknown");
    if (!hasNonUnknown) {
      setFormError(
        "Minimal satu item checklist harus dijawab selain 'Tidak tahu'."
      );
      scrollToTopRespectingMotion();
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitChecklist({
        placeId,
        answers,
        notes: notes.trim() || undefined,
        aiAudit: aiAudit
          ? {
              photoQuality: aiAudit.photoQuality,
              qualityReason: aiAudit.qualityReason,
              authenticityWarning: aiAudit.authenticityWarning,
              hazard: aiAudit.hazard
                ? {
                    detected: aiAudit.hazard.detected,
                    severity: aiAudit.hazard.severity,
                    title: aiAudit.hazard.title,
                  }
                : null,
              detectedSummary: aiAudit.detectedSummary,
              suggestions: aiAudit.suggestions.map((s) => ({
                code: s.code,
                value: s.value,
                reason: s.reason,
              })),
            }
          : undefined,
      });

      if (!result.ok) {
        setFormError(result.error.message);
        setFieldErrors(result.error.fieldErrors ?? {});
        scrollToTopRespectingMotion();
        return;
      }

      setSubmittedInfo({
        submissionId: result.data.submissionId,
        message: result.message,
        supersededCount: result.data.supersededCount,
      });
      scrollToTopRespectingMotion();
    } catch {
      setFormError("Gagal mengirim penilaian. Periksa koneksi lalu coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submittedInfo) {
    return (
      <div className="space-y-5 rounded-card border-2 border-score-very bg-surface p-6">
        <StatusPill status="pending" />
        <div className="space-y-2">
          <h2 className="font-display text-2xl font-bold text-ink">
            Penilaian terkirim
          </h2>
          <p className="max-w-prose text-base text-ink-muted">
            {submittedInfo.message}
          </p>
          {submittedInfo.supersededCount > 0 && (
            <p className="max-w-prose text-sm text-ink-muted">
              Penilaian sebelumnya milik kamu untuk lokasi ini sudah ditandai{" "}
              <strong className="text-ink">Digantikan</strong> (riwayat tetap
              tersimpan).
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            href="/me/submissions"
            className="inline-flex min-h-12 items-center rounded-control bg-primary px-5 text-base font-bold text-white hover:bg-primary-hover"
          >
            Lihat status penilaian saya
          </Link>
          <Link
            href="/map"
            className="inline-flex min-h-12 items-center rounded-control border-2 border-primary bg-surface px-5 text-base font-bold text-primary hover:bg-primary-tint"
          >
            Kembali ke peta
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {/* Panel AI Auto-Audit Foto (Gemini Vision) */}
      <section
        aria-labelledby="heading-ai-audit"
        className="space-y-4 rounded-card border-2 border-primary/35 bg-surface p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <span className="inline-flex items-center rounded-pill bg-primary-tint px-2.5 py-0.5 text-xs font-bold text-primary">
              AI Auto-Audit · Gemini Vision
            </span>
            <h2
              id="heading-ai-audit"
              className="font-display text-xl font-bold text-ink"
            >
              Isi cepat dari foto fasilitas (opsional)
            </h2>
            <p className="max-w-prose text-sm text-ink-muted">
              Unggah foto pintu masuk, ramp, koridor, lift, atau toilet. AI
              mendeteksi elemen aksesibilitas dan mengisi draf checklist
              otomatis — kamu tetap bisa mengoreksi sebelum dikirim ke
              moderasi admin.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex-1 space-y-2">
            <label
              htmlFor="ai-photo-upload"
              className="block text-sm font-bold text-ink"
            >
              Pilih foto bukti (JPEG, PNG, atau WEBP, maks. 4 MB)
            </label>
            <input
              ref={fileInputRef}
              id="ai-photo-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              disabled={analyzingAi || submitting}
              className="block w-full rounded-control border border-line-strong bg-canvas px-3 py-2 text-sm text-ink file:mr-3 file:rounded-control file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white hover:file:bg-primary-hover"
            />
          </div>

          <Button
            type="button"
            variant="primary"
            data-voice-action="analyze_photo"
            onClick={handleAnalyzePhoto}
            loading={analyzingAi}
            loadingLabel="Menganalisis foto..."
            disabled={!selectedFile || submitting}
            className="shrink-0 sm:self-end"
          >
            Analisis Otomatis
          </Button>
        </div>

        {previewUrl && (
          <div className="flex flex-col gap-3 rounded-card border border-line bg-canvas p-3 sm:flex-row sm:items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Pratinjau foto fasilitas yang akan dianalisis AI"
              className="h-28 w-40 rounded-control border border-line object-cover"
            />
            <div className="space-y-1 text-sm">
              <p className="font-bold text-ink">
                {selectedFile?.name ?? "Foto siap dianalisis"}
              </p>
              <p className="text-xs text-ink-muted">
                Klik <strong className="text-ink">Analisis Otomatis</strong>{" "}
                untuk mendeteksi ramp, pegangan tangan, atau jalur pemandu. Foto
                tidak disimpan permanen demi menjaga privasi.
              </p>
            </div>
          </div>
        )}

        {aiError && (
          <ToastAlert
            tone="error"
            title="Analisis AI tidak tersedia"
            onClose={() => setAiError(null)}
          >
            {aiError}
          </ToastAlert>
        )}

        {aiAudit && (
          <div
            aria-live="polite"
            className="space-y-2.5 rounded-card border border-line-strong bg-canvas p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center rounded-pill border px-3 py-0.5 text-xs font-bold ${
                  QUALITY_BADGE[aiAudit.photoQuality].className
                }`}
              >
                {QUALITY_BADGE[aiAudit.photoQuality].label}
              </span>
              <span className="text-xs font-bold text-primary">
                {aiAudit.suggestions.length} kriteria terdeteksi otomatis
              </span>
            </div>
            <p className="text-sm font-bold text-ink">
              {aiAudit.detectedSummary}
            </p>
            <p className="text-xs text-ink-muted">{aiAudit.qualityReason}</p>

            {aiAudit.authenticityWarning && (
              <div className="rounded-control border border-score-fair bg-score-fair-tint px-3 py-2 text-xs font-bold text-ink">
                ⚠ {aiAudit.authenticityWarning}
              </div>
            )}

            {aiAudit.hazard?.detected && (
              <div className="space-y-2 rounded-control border-2 border-score-hard bg-score-hard-tint p-3.5 text-sm">
                <p className="font-bold text-score-hard">
                  ⚠ BAHAYA KESELAMATAN TERDETEKSI AI:{" "}
                  <span className="text-ink">{aiAudit.hazard.title}</span>
                </p>
                <p className="text-xs text-ink">{aiAudit.hazard.description}</p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    variant="danger-outline"
                    loading={reportingHazard}
                    loadingLabel="Mengirim peringatan..."
                    onClick={handleReportAiHazard}
                  >
                    Laporkan sebagai Hambatan Kritis
                  </Button>
                  {hazardFeedback && (
                    <span className="text-xs font-bold text-ink">
                      {hazardFeedback}
                    </span>
                  )}
                </div>
              </div>
            )}

            {aiAudit.photoQuality === "clear" && aiAudit.suggestions.length > 0 && (
              <p className="text-xs text-primary">
                ✓ Draf jawaban sudah diisi pada checklist di bawah. Silakan cek
                dan perbaiki jika kondisi di lapangan berbeda.
              </p>
            )}
          </div>
        )}
      </section>

      {/* Progres ringkas */}
      <div className="checklist-sticky-progress z-30 space-y-1.5 rounded-card border border-line bg-surface/95 px-3.5 py-2.5 shadow-float backdrop-blur-xs sm:space-y-2 sm:p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-display text-sm font-bold text-ink sm:text-base">
            Progres penilaian
          </p>
          <span
            aria-live="polite"
            className="rounded-pill bg-primary-tint px-2.5 py-0.5 text-xs font-bold text-primary tabular-nums sm:px-3 sm:text-sm"
          >
            {answeredCount} dari {totalCount} terisi ({progressPercent}%)
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Progres pengisian checklist"
          aria-valuemin={0}
          aria-valuemax={totalCount}
          aria-valuenow={answeredCount}
          className="h-2 w-full overflow-hidden rounded-pill bg-canvas ring-1 ring-line sm:h-2.5"
        >
          <div
            className="h-full rounded-pill bg-primary transition-[width] duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {formError && (
        <ToastAlert
          tone="error"
          title="Penilaian belum bisa dikirim"
          onClose={() => setFormError(null)}
        >
          <p>{formError}</p>
          {fieldErrors.answers?.[0] && (
            <p className="mt-1 font-bold">{fieldErrors.answers[0]}</p>
          )}
        </ToastAlert>
      )}

      {/* Panduan konsistensi pilihan jawaban */}
      <div className="rounded-card border border-line bg-surface p-4 text-sm">
        <p className="mb-1.5 font-display font-bold text-ink">
          Panduan memilih jawaban
        </p>
        <p className="mb-3 text-[13px] text-ink-muted">
          Target pengisian sekitar 3 menit. Pilih{" "}
          <strong className="text-ink">Tidak tahu</strong> atau lewati item yang
          tidak sempat kamu periksa, mengosongkan lebih baik daripada menebak.
        </p>
        <dl className="grid gap-2 sm:grid-cols-2">
          <div>
            <dt className="font-bold text-ink">Ya</dt>
            <dd className="text-ink-muted">
              Tersedia lengkap dan dapat dipakai mandiri dengan aman.
            </dd>
          </div>
          <div>
            <dt className="font-bold text-ink">Sebagian</dt>
            <dd className="text-ink-muted">
              Ada, tetapi kurang memadai atau hanya di sebagian area/pintu.
            </dd>
          </div>
          <div>
            <dt className="font-bold text-ink">Tidak</dt>
            <dd className="text-ink-muted">
              Tidak tersedia atau terhalang sehingga tidak dapat digunakan.
            </dd>
          </div>
          <div>
            <dt className="font-bold text-ink">Tidak tahu</dt>
            <dd className="text-ink-muted">
              Tidak sempat diperiksa (dikeluarkan dari perhitungan skor).
            </dd>
          </div>
        </dl>
      </div>

      {/* 6 kategori A-F */}
      <div className="space-y-8">
        {groupedCriteria.map((category) => (
          <fieldset key={category.code} className="space-y-3">
            <legend className="mb-3 flex w-full items-center gap-2.5 border-b border-line pb-2 font-display text-xl font-bold text-ink">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-primary text-sm font-bold text-white">
                {category.code}
              </span>
              <span>{category.name}</span>
            </legend>

            <div className="space-y-3">
              {category.items.map((item) => {
                const suggestion = aiSuggestionByCode.get(item.code);
                const rawAnswer = answers[item.code] as
                  | AnswerApiValue
                  | undefined;
                const selectedVal: AnswerApiValue | "" = rawAnswer ?? "";
                const mismatch =
                  suggestion !== undefined &&
                  rawAnswer !== undefined &&
                  rawAnswer !== "unknown" &&
                  ((suggestion.value === "no" && rawAnswer === "yes") ||
                    (suggestion.value === "yes" && rawAnswer === "no"));

                return (
                  <ChecklistItem
                    key={item.code}
                    code={item.code}
                    label={item.label}
                    helpText={item.helpText}
                    value={selectedVal}
                    onChange={(val) => handleAnswerChange(item.code, val)}
                    aiHint={
                      suggestion
                        ? {
                            suggestedValue: suggestion.value,
                            reason: suggestion.reason,
                            mismatch,
                          }
                        : undefined
                    }
                    error={fieldErrors[`answers.${item.code}`]?.[0]}
                    disabled={submitting}
                  />
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>

      {/* Catatan tambahan */}
      <div className="rounded-card border border-line bg-surface p-5">
        <TextareaField
          id="checklist-notes"
          name="notes"
          label="Catatan tambahan (opsional)"
          helpText={`Jelaskan kondisi lapangan atau hambatan tertentu (${notes.length}/1000 karakter).`}
          placeholder="Mis. Pintu belakang lebih landai daripada pintu depan, atau lift sedang dalam perbaikan."
          value={notes}
          maxLength={1000}
          onChange={(e) => setNotes(e.target.value)}
          error={fieldErrors.notes?.[0]}
          disabled={submitting}
        />
      </div>

      {/* Tombol kirim */}
      <div className="flex flex-col gap-3 rounded-card border border-line bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-prose text-sm text-ink-muted">
          Penilaian akan masuk dengan status{" "}
          <strong className="text-ink">Menunggu moderasi</strong> sebelum
          memengaruhi skor publik.
        </p>
        <Button
          type="submit"
          loading={submitting}
          loadingLabel="Mengirim penilaian..."
          className="shrink-0"
        >
          Kirim penilaian
        </Button>
      </div>
    </form>
  );
}
