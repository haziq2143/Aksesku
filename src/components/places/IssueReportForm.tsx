"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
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
  LinkButton,
  SelectField,
  StatusPill,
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
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [category, setCategory] =
    useState<IssueCategoryApiCode>("guiding_block");
  const [severity, setSeverity] = useState<IssueSeverityApiCode>("moderate");
  const [durationHours, setDurationHours] = useState<IssueDurationHours>(48);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [submittedInfo, setSubmittedInfo] = useState<{
    message: string;
    durationHours: IssueDurationHours;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const selectedCategoryMeta = ISSUE_CATEGORIES.find(
    (c) => c.apiCode === category
  );

  async function compressIssuePhoto(file: File): Promise<string> {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Gagal membaca gambar."));
        el.src = objectUrl;
      });

      const maxDim = 960;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Browser tidak mendukung kompresi gambar.");
      ctx.drawImage(img, 0, 0, width, height);

      let dataUrl = canvas.toDataURL("image/jpeg", 0.78);
      if (dataUrl.length > 420_000) {
        dataUrl = canvas.toDataURL("image/jpeg", 0.62);
      }
      if (dataUrl.length > 450_000) {
        throw new Error(
          "Ukuran foto masih terlalu besar setelah dikompresi. Coba ambil foto dengan resolusi lebih kecil."
        );
      }
      return dataUrl;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setPhotoError(null);
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPhotoError("Format foto harus JPEG, PNG, atau WEBP.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setPhotoError("Ukuran file foto maksimal 6 MB.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setCompressingPhoto(true);
    try {
      const compressed = await compressIssuePhoto(file);
      setPhotoDataUrl(compressed);
    } catch (err) {
      setPhotoDataUrl(null);
      setPhotoError(
        err instanceof Error ? err.message : "Gagal memproses foto."
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
    } finally {
      setCompressingPhoto(false);
    }
  }

  function handleRemovePhoto() {
    setPhotoDataUrl(null);
    setPhotoError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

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
        photoDataUrl,
      });

      if (!result.ok) {
        setFieldErrors(result.error.fieldErrors ?? {});
        setFeedback({ tone: "error", text: result.error.message });
        return;
      }

      setTitle("");
      setDescription("");
      handleRemovePhoto();
      setOpen(false);
      setSubmittedInfo({
        message: result.message,
        durationHours,
      });
      router.refresh();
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

      {submittedInfo && (
        <div
          role="status"
          className="space-y-3 rounded-card border-2 border-score-very bg-surface p-4 sm:p-5"
        >
          <StatusPill status="pending" />
          <div className="space-y-1">
            <h3 className="font-display text-lg font-bold text-ink">
              Laporan hambatan terkirim
            </h3>
            <p className="max-w-prose text-sm text-ink-muted">
              {submittedInfo.message} Peringatan akan tampil ke publik dan
              aktif selama{" "}
              <strong className="text-ink">
                {submittedInfo.durationHours} jam
              </strong>{" "}
              setelah diverifikasi admin.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <LinkButton href="/me/submissions" variant="primary">
              Lihat di Kontribusi saya
            </LinkButton>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setSubmittedInfo(null);
                setOpen(true);
              }}
            >
              Lapor hambatan lain
            </Button>
          </div>
        </div>
      )}

      {!isSignedIn ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-canvas p-4">
          <p className="max-w-prose text-sm text-ink-muted">
            Menemukan <strong className="text-ink">guiding block</strong> rusak,
            lift mati, atau trotoar dibongkar di {placeName}? Masuk untuk
            mengirim peringatan sementara (24–72 jam) agar diverifikasi admin.
          </p>
          <LinkButton
            href={`/login?callbackUrl=${encodeURIComponent(`/places/${placeId}`)}`}
            variant="secondary"
          >
            Masuk untuk lapor hambatan
          </LinkButton>
        </div>
      ) : !open ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-canvas p-4">
          <p className="max-w-prose text-sm text-ink-muted">
            Ada gangguan hari ini (mis. lift mati, ramp terhalang, atau trotoar
            dibongkar)? Kirim{" "}
            <strong className="text-ink">peringatan sementara</strong> (24–72
            jam). Laporan akan diperiksa admin dulu sebelum tampil ke publik dan
            memengaruhi skor.
          </p>
          <Button
            type="button"
            variant="secondary"
            data-voice-action="report_issue"
            onClick={() => {
              setOpen(true);
              setFeedback(null);
              setSubmittedInfo(null);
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
              className="min-h-11 rounded-control px-3 text-sm font-bold text-ink-muted hover:bg-surface hover:text-ink"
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
              Tingkat risiko dan dampak skor sementara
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
            label="Lokasi detail dan jalur alternatif (jika ada)"
            placeholder="Jelaskan posisi persisnya (mis. pintu utara atau dekat loket 2) agar admin mudah memverifikasi dan pengguna lain tahu bagian mana yang harus dihindari."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
            maxLength={800}
            error={fieldErrors.description?.[0]}
          />

          <div className="space-y-2 rounded-card border border-line bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="issue-photo"
                className="text-sm font-bold text-ink"
              >
                Bukti foto lapangan (opsional)
              </label>
              {photoDataUrl && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="text-xs font-bold text-score-limited hover:underline"
                >
                  Hapus foto
                </button>
              )}
            </div>
            <p className="text-xs text-ink-muted">
              Format JPEG, PNG, atau WEBP (otomatis dikompresi). Foto membantu
              admin memverifikasi laporan lebih cepat.
            </p>
            <input
              ref={fileInputRef}
              id="issue-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoChange}
              className="block w-full text-sm text-ink file:mr-3 file:rounded-control file:border file:border-line-strong file:bg-canvas file:px-3 file:py-2 file:text-xs file:font-bold file:text-ink hover:file:bg-primary-tint"
            />
            {compressingPhoto && (
              <p className="text-xs font-medium text-ink-muted">
                Mengompresi foto...
              </p>
            )}
            {(photoError || fieldErrors.photoDataUrl?.[0]) && (
              <p className="text-xs font-bold text-score-hard" role="alert">
                {photoError ?? fieldErrors.photoDataUrl?.[0]}
              </p>
            )}
            {photoDataUrl && (
              <div className="overflow-hidden rounded-control border border-line bg-canvas">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoDataUrl}
                  alt="Pratinjau bukti foto hambatan"
                  className="max-h-56 w-full object-contain"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            <Button
              type="button"
              variant="secondary"
              disabled={submitting || compressingPhoto}
              onClick={() => setOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={compressingPhoto}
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
