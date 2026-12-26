"use client";

import type { AnswerApiValue } from "@/config/scoring";
import { AlertIcon, CheckIcon } from "./Icons";

export type ChecklistItemProps = {
  code: string;
  label: string;
  helpText: string;
  value: AnswerApiValue | "";
  onChange: (nextValue: AnswerApiValue) => void;
  aiHint?: {
    suggestedValue: AnswerApiValue;
    reason: string;
    mismatch: boolean;
  };
  error?: string;
  disabled?: boolean;
};

const ANSWER_LABEL_ID: Record<AnswerApiValue, string> = {
  yes: "Ya",
  partial: "Sebagian",
  no: "Tidak",
  unknown: "Tidak tahu",
};

const OPTIONS: ReadonlyArray<{ value: AnswerApiValue; label: string }> = [
  { value: "yes", label: "Ya" },
  { value: "partial", label: "Sebagian" },
  { value: "no", label: "Tidak" },
  { value: "unknown", label: "Tidak tahu" },
];

export function ChecklistItem({
  code,
  label,
  helpText,
  value,
  onChange,
  aiHint,
  error,
  disabled = false,
}: ChecklistItemProps) {
  const helpId = `checklist-${code}-help`;
  const errorId = `checklist-${code}-error`;
  const describedBy = error ? `${helpId} ${errorId}` : helpId;

  return (
    <fieldset
      disabled={disabled}
      aria-describedby={describedBy}
      className={`rounded-card border bg-surface p-4 ${
        error ? "border-2 border-score-limited" : "border-line"
      }`}
    >
      <legend className="float-left mb-1.5 w-full text-base font-bold text-ink">
        <span className="mr-1.5 text-primary">{code}</span>
        {label}
      </legend>
      <p id={helpId} className="clear-both mb-3 max-w-prose text-sm text-ink-muted">
        {helpText}
      </p>

      {aiHint && (
        <div
          className={`mb-3 rounded-control border px-3 py-2 text-xs ${
            aiHint.mismatch
              ? "border-score-hard bg-score-hard-tint text-ink"
              : "border-primary bg-primary-tint text-ink"
          }`}
        >
          <p className="flex items-center gap-1.5 font-bold">
            {aiHint.mismatch && (
              <AlertIcon size={14} className="shrink-0 text-score-hard" />
            )}
            <span>
              {aiHint.mismatch ? "Peringatan AI, cek ulang: " : "Saran AI: "}
              {ANSWER_LABEL_ID[aiHint.suggestedValue]}
            </span>
          </p>
          <p className="mt-0.5 text-ink-muted">{aiHint.reason}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {OPTIONS.map((option) => {
          const isSelected = value === option.value;
          const inputId = `checklist-${code}-${option.value}`;
          return (
            <label
              key={option.value}
              htmlFor={inputId}
              className={`checklist-option relative flex min-h-14 cursor-pointer items-center justify-between gap-1.5 rounded-control border-2 px-2.5 py-2 text-sm font-bold transition-colors sm:gap-2 sm:px-3.5 sm:py-2.5 sm:text-base ${
                isSelected
                  ? "border-primary bg-primary-tint text-ink"
                  : "border-line-strong bg-surface text-ink hover:bg-canvas"
              } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
            >
              <input
                id={inputId}
                type="radio"
                name={`answers.${code}`}
                value={option.value}
                checked={isSelected}
                onChange={() => onChange(option.value)}
                disabled={disabled}
                className="sr-only"
              />
              <span className="whitespace-nowrap">{option.label}</span>
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-pill border-2 ${
                  isSelected
                    ? "border-primary bg-primary text-white"
                    : "border-line-strong bg-surface"
                }`}
              >
                {isSelected && <CheckIcon size={12} />}
              </span>
            </label>
          );
        })}
      </div>

      {error && (
        <p
          id={errorId}
          role="alert"
          className="mt-2.5 flex items-center gap-1.5 text-sm font-bold text-score-limited"
        >
          <AlertIcon size={16} className="shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </fieldset>
  );
}
