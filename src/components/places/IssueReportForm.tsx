"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { createIssueReport } from "@/actions/issues";
import {
  ISSUE_CATEGORIES,
  ISSUE_DURATION_OPTIONS,
  ISSUE_SEVERITIES,
  type IssueCategoryApiCode,
  type IssueDurationHours,
  type IssueSeverityApiCode,
} from "@/config/issues";
import {
  Button,
  SelectField,
  TextField,
  TextareaField,
  ToastAlert,
} from "@/components/ui";

export function IssueReportForm({
  placeId,
  placeName,
  isSignedIn,
}: {
  placeId: string;
  placeName: string;
  isSignedIn: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] =
    useState<IssueCategoryApiCode>("guiding_block");
  const [severity, setSeverity] = useState<IssueSeverityApiCode>("moderate");
  const [durationHours, setDurationHours] = useState<IssueDurationHours>(48);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const selectedCategoryMeta = ISSUE_CATEGORIES.find(
    (c) => c.apiCode === category
  );

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    setFieldErrors({});

    try {
      const result = await createIssueReport({
        placeId,
        category,
        severity,
        isTemporary: true,
        durationHours,
        title,
        description,
      });

      if (!result.ok) {
        setFieldErrors(result.error.fieldErrors ?? {});
        setFeedback({ tone: "error", text: result.error.message });
        return;
      }

      setTitle("");
      setDescription("");
      setOpen(false);
      setFeedback({ tone: "success", text: result.message });
    } catch {
      setFeedback({
        tone: "error",
        text: "Terjadi gangguan koneksi saat mengirim laporan hambatan.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <ToastAlert
          tone={feedback.tone}
          title={
            feedback.tone === "success"
              ? "Laporan hambatan terkirim"
              : "Gagal mengirim laporan"
          }
          onClose={() => setFeedback(null)}
        >
          {feedback.text}
        </ToastAlert>
      )}

      {!isSignedIn ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-canvas p-4">
          <p className="max-w-prose text-sm text-ink-muted">
            Menemukan <strong className="text-ink">guiding block</strong> rusak,
            lift mati, atau trotoar dibongkar di {placeName}? Masuk untuk
            mengirim peringatan sementara (24–72 jam) agar diverifikasi admin.
          </p>
          <Link
            href={`/login?callbackUrl=${encodeURIComponent(`/places/${placeId}`)}`}
            className="inline-flex min-h-11 items-center rounded-control border-2 border-primary bg-surface px-4 text-sm font-bold text-primary hover:bg-primary-tint"
          >
            Masuk untuk lapor hambatan
          </Link>
        </div>
      ) : !open ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-canvas p-4">
          <p className="max-w-prose text-sm text-ink-muted">
            Ada gangguan hari ini (mis. lift mati, ramp terhalang, atau trotoar
            dibongkar)? Kirim <strong className="text-ink">Temporary Alert</strong>{" "}
            dengan batas waktu 24–72 jam.
          </p>
          <Button
            type="button"
            variant="secondary"
            data-voice-action="report_issue"
            onClick={() => {
              setOpen(true);
              setFeedback(null);
            }}
          >
            Laporkan hambatan sementara
          </Button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-card border border-line-strong bg-canvas p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <h3 className="font-display text-lg font-bold text-ink">
              Laporkan hambatan sementara di {placeName}
            </h3>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-10 rounded-control px-3 text-sm font-bold text-ink-muted hover:bg-surface hover:text-ink"
            >
              Tutup formulir
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              id="issue-category"
              label="Jenis hambatan"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as IssueCategoryApiCode)
              }
              options={ISSUE_CATEGORIES.map((c) => ({
                value: c.apiCode,
                label: c.label,
              }))}
              helpText={selectedCategoryMeta?.hint}
              error={fieldErrors.category?.[0]}
            />

            <SelectField
              id="issue-duration"
              label="Masa aktif peringatan"
              value={String(durationHours)}
              onChange={(e) =>
                setDurationHours(Number(e.target.value) as IssueDurationHours)
              }
              options={ISSUE_DURATION_OPTIONS.map((opt) => ({
                value: String(opt.hours),
                label: opt.label,
              }))}
              helpText="Setelah kedaluwarsa, skor lokasi otomatis pulih ke nilai normal."
            />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-base font-bold text-ink">
              Tingkat risiko &amp; dampak skor sementara
            </legend>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {ISSUE_SEVERITIES.map((sev) => {
                const selected = severity === sev.apiCode;
                return (
                  <label
                    key={sev.apiCode}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-card border-2 p-3 transition-colors ${
                      selected
                        ? sev.apiCode === "critical"
                          ? "border-score-hard bg-score-hard-tint"
                          : "border-score-limited bg-score-limited-tint"
                        : "border-line bg-surface hover:bg-canvas"
                    }`}
                  >
                    <input
                      type="radio"
                      name="issue-severity"
                      value={sev.apiCode}
                      checked={selected}
                      onChange={() => setSeverity(sev.apiCode)}
                      className="mt-1 h-4 w-4 accent-primary"
                    />
                    <span className="space-y-0.5">
                      <span className="block text-sm font-bold text-ink">
                        {sev.label}
                      </span>
                      <span className="block text-xs text-ink-muted">
                        {sev.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <TextField
            id="issue-title"
            label="Ringkasan hambatan"
            placeholder="Contoh: Lift menuju lantai 2 mati sementara"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={120}
            error={fieldErrors.title?.[0]}
          />

          <TextareaField
            id="issue-description"
            label="Lokasi detail & jalur alternatif (jika ada)"
            placeholder="Jelaskan posisi persisnya (mis. pintu utara / dekat loket 2) agar admin mudah memverifikasi dan pengguna lain tahu bagian mana yang harus dihindari."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
            maxLength={800}
            error={fieldErrors.description?.[0]}
          />

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            <Button
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={() => setOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              loadingLabel="Mengirim laporan..."
            >
              Kirim peringatan sementara
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
