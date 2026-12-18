"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import {
  CRITERIA,
  CRITERION_CATEGORIES,
  type AnswerApiValue,
} from "@/config/scoring";
import { submitChecklist } from "@/actions/submissions";
import {
  Button,
  ChecklistItem,
  StatusPill,
  TextareaField,
  ToastAlert,
} from "@/components/ui";
import { ReadAloudButton } from "@/components/a11y/ReadAloudButton";

type ChecklistFormProps = {
  placeId: string;
};

export function ChecklistForm({ placeId }: ChecklistFormProps) {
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

  const groupedCriteria = useMemo(
    () =>
      CRITERION_CATEGORIES.map((category) => ({
        ...category,
        items: CRITERIA.filter((c) => c.categoryCode === category.code),
      })),
    []
  );

  const answeredCount = Object.keys(answers).length;
  const totalCount = CRITERIA.length;
  const progressPercent = Math.round((answeredCount / totalCount) * 100);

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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const hasNonUnknown = Object.values(answers).some((v) => v !== "unknown");
    if (!hasNonUnknown) {
      setFormError(
        "Minimal satu item checklist harus dijawab selain 'Tidak tahu'."
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitChecklist({
        placeId,
        answers,
        notes: notes.trim() || undefined,
      });

      if (!result.ok) {
        setFormError(result.error.message);
        setFieldErrors(result.error.fieldErrors ?? {});
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      setSubmittedInfo({
        submissionId: result.data.submissionId,
        message: result.message,
        supersededCount: result.data.supersededCount,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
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
      {/* Progres sticky di atas form */}
      <div className="sticky top-[72px] z-30 space-y-2.5 rounded-card border border-line bg-surface/95 p-4 shadow-float backdrop-blur-xs">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-display text-base font-bold text-ink">
            Progres penilaian
          </p>
          <span
            aria-live="polite"
            className="rounded-pill bg-primary-tint px-3 py-0.5 text-sm font-bold text-primary tabular-nums"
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
          className="h-2.5 w-full overflow-hidden rounded-pill bg-canvas ring-1 ring-line"
        >
          <div
            className="h-full rounded-pill bg-primary transition-[width] duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <p className="text-[13px] text-ink-muted">
          Target pengisian sekitar 3 menit. Pilih{" "}
          <strong className="text-ink">Tidak tahu</strong> atau lewati item yang
          tidak sempat kamu periksa — mengosongkan lebih baik daripada menebak.
        </p>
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

      {/* Panduan konsistensi pilihan jawaban (Ya / Sebagian / Tidak / Tidak tahu) */}
      <div className="rounded-card border border-line bg-surface p-4 text-sm">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="font-display font-bold text-ink">
            Panduan memilih jawaban
          </p>
          <ReadAloudButton
            label="Bacakan panduan"
            text={`Panduan memilih jawaban checklist. Saat ini ${answeredCount} dari ${totalCount} item sudah terisi. Pilih Ya jika tersedia lengkap dan dapat dipakai mandiri dengan aman. Pilih Sebagian jika ada tetapi kurang memadai atau hanya di sebagian area. Pilih Tidak jika tidak tersedia atau terhalang. Pilih Tidak tahu jika tidak sempat diperiksa. Minimal satu item harus dijawab selain Tidak tahu.`}
          />
        </div>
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

      {/* 6 kategori A-F: setiap kategori satu <fieldset> + <legend> */}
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
              {category.items.map((item) => (
                <ChecklistItem
                  key={item.code}
                  code={item.code}
                  label={item.label}
                  helpText={item.helpText}
                  value={answers[item.code] ?? ""}
                  onChange={(val) => handleAnswerChange(item.code, val)}
                  error={fieldErrors[`answers.${item.code}`]?.[0]}
                  disabled={submitting}
                />
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      {/* Catatan tambahan opsional */}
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
