import type { ReactNode } from "react";
import { ScoreShapeIcon } from "./Icons";

export type EmptyStateProps = {
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({
  title,
  description,
  action,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-start gap-3 rounded-card border border-dashed border-line-strong bg-surface p-6 text-left ${className}`}
    >
      <ScoreShapeIcon
        icon="circle-help"
        size={28}
        className="text-ink-muted"
      />
      <div className="max-w-prose space-y-1">
        <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
        <p className="text-base text-ink-muted">{description}</p>
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
