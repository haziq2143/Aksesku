"use client";

import { Button, TextareaField } from "@/components/ui";

type RejectConfirmBoxProps = {
  id: string;
  title: string;
  confirmLabel: string;
  reviewNote: string;
  loading: boolean;
  disabled: boolean;
  onChangeNote: (value: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
};

export function RejectConfirmBox({
  id,
  title,
  confirmLabel,
  reviewNote,
  loading,
  disabled,
  onChangeNote,
  onConfirm,
  onCancel,
}: RejectConfirmBoxProps) {
  return (
    <div className="space-y-3 rounded-card border-2 border-score-limited bg-score-limited-tint p-4">
      <p className="font-bold text-ink">{title}</p>
      <TextareaField
        id={id}
        label="Alasan penolakan (opsional)"
        placeholder="Contoh: foto kurang jelas, titik koordinat belum tepat, atau lokasi sudah tercatat."
        value={reviewNote}
        onChange={(e) => onChangeNote(e.target.value)}
        maxLength={400}
        helpText="Ditampilkan ke kontributor di halaman Kontribusi saya agar mudah diperbaiki."
      />
      <div className="flex flex-wrap gap-2.5">
        <Button
          variant="danger-outline"
          loading={loading}
          loadingLabel="Menolak..."
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={onCancel}
        >
          Batal
        </Button>
      </div>
    </div>
  );
}
