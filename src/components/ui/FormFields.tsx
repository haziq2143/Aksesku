import type {
  InputHTMLAttributes,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { AlertIcon } from "./Icons";

type BaseFieldProps = {
  id: string;
  label: string;
  helpText?: string;
  error?: string;
};

export type TextFieldProps = BaseFieldProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, "id">;

export function TextField({
  id,
  label,
  helpText,
  error,
  className = "",
  ...rest
}: TextFieldProps) {
  const helpId = helpText ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy =
    [helpId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-base font-bold text-ink">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`block min-h-12 w-full rounded-control border bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-ink-muted disabled:cursor-not-allowed disabled:bg-canvas ${
          error ? "border-2 border-score-limited" : "border-line-strong"
        } ${className}`}
        {...rest}
      />
      {helpText && (
        <p id={helpId} className="text-sm text-ink-muted">
          {helpText}
        </p>
      )}
      {error && (
        <p
          id={errorId}
          role="alert"
          className="flex items-center gap-1.5 text-sm font-bold text-score-limited"
        >
          <AlertIcon size={16} className="shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

export type SelectFieldProps = BaseFieldProps &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, "id"> & {
    options: ReadonlyArray<{ value: string; label: string }>;
    placeholder?: string;
  };

export function SelectField({
  id,
  label,
  helpText,
  error,
  options,
  placeholder,
  className = "",
  ...rest
}: SelectFieldProps) {
  const helpId = helpText ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy =
    [helpId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-base font-bold text-ink">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`aksesku-select aksesku-select-lg block h-12 min-h-12 w-full appearance-none truncate rounded-control border bg-surface py-0 pl-3.5 pr-10 text-base text-ink disabled:cursor-not-allowed disabled:bg-canvas ${
            error ? "border-2 border-score-limited" : "border-line-strong"
          } ${className}`}
          {...rest}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted"
        >
          <path
            d="M6 9l6 6 6-6"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {helpText && (
        <p id={helpId} className="text-sm text-ink-muted">
          {helpText}
        </p>
      )}
      {error && (
        <p
          id={errorId}
          role="alert"
          className="flex items-center gap-1.5 text-sm font-bold text-score-limited"
        >
          <AlertIcon size={16} className="shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

export type TextareaFieldProps = BaseFieldProps &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id">;

export function TextareaField({
  id,
  label,
  helpText,
  error,
  className = "",
  ...rest
}: TextareaFieldProps) {
  const helpId = helpText ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy =
    [helpId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-base font-bold text-ink">
        {label}
      </label>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`block min-h-28 w-full rounded-control border bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-ink-muted disabled:cursor-not-allowed disabled:bg-canvas ${
          error ? "border-2 border-score-limited" : "border-line-strong"
        } ${className}`}
        {...rest}
      />
      {helpText && (
        <p id={helpId} className="text-sm text-ink-muted">
          {helpText}
        </p>
      )}
      {error && (
        <p
          id={errorId}
          role="alert"
          className="flex items-center gap-1.5 text-sm font-bold text-score-limited"
        >
          <AlertIcon size={16} className="shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
