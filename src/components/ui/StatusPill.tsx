import { CheckIcon, HourglassIcon, RefreshIcon, XIcon } from "./Icons";

export type ModerationStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "superseded"
  | "resolved";

const STATUS_META: Record<
  ModerationStatus,
  {
    label: string;
    className: string;
    icon: "hourglass" | "check" | "x" | "refresh";
  }
> = {
  pending: {
    label: "Menunggu moderasi",
    className:
      "border border-score-fair bg-score-fair-tint text-ink",
    icon: "hourglass",
  },
  approved: {
    label: "Disetujui",
    className:
      "border border-score-very bg-score-very-tint text-ink",
    icon: "check",
  },
  rejected: {
    label: "Ditolak",
    className:
      "border border-score-hard bg-score-hard-tint text-ink",
    icon: "x",
  },
  superseded: {
    label: "Digantikan",
    className:
      "border border-dashed border-ink-muted bg-score-unavailable-tint text-ink",
    icon: "refresh",
  },
  resolved: {
    label: "Sudah diperbaiki",
    className:
      "border border-primary bg-primary-tint text-ink",
    icon: "check",
  },
};

export function StatusPill({
  status,
  className = "",
}: {
  status: ModerationStatus;
  className?: string;
}) {
  const meta = STATUS_META[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-sm font-bold ${meta.className} ${className}`}
    >
      {meta.icon === "hourglass" && <HourglassIcon size={14} />}
      {meta.icon === "check" && <CheckIcon size={14} />}
      {meta.icon === "x" && <XIcon size={14} />}
      {meta.icon === "refresh" && <RefreshIcon size={14} />}
      <span>{meta.label}</span>
    </span>
  );
}
