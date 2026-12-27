import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "danger-outline";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  loading?: boolean;
  loadingLabel?: string;
  children: ReactNode;
};

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-white border border-primary shadow-xs hover:bg-primary-hover disabled:bg-ink-muted disabled:border-ink-muted disabled:shadow-none",
  secondary:
    "bg-surface text-primary border-[1.5px] border-primary hover:bg-primary-tint disabled:text-ink-muted disabled:border-line-strong disabled:bg-canvas",
  "danger-outline":
    "bg-surface text-score-limited border-[1.5px] border-score-limited hover:bg-score-limited-tint disabled:text-ink-muted disabled:border-line-strong disabled:bg-canvas",
};

export function buttonClassName(
  variant: ButtonVariant = "primary",
  className = ""
) {
  return `aksesku-press inline-flex min-h-12 min-w-11 items-center justify-center gap-2 rounded-control px-5 text-base font-bold transition-colors disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${className}`;
}

export function Button({
  variant = "primary",
  loading = false,
  loadingLabel = "Memproses...",
  disabled,
  className = "",
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={buttonClassName(variant, className)}
      {...rest}
    >
      {loading ? loadingLabel : children}
    </button>
  );
}

export type LinkButtonProps = Omit<
  ComponentProps<typeof Link>,
  "className" | "children"
> & {
  variant?: ButtonVariant;
  className?: string;
  children: ReactNode;
};

export function LinkButton({
  variant = "primary",
  className = "",
  children,
  ...rest
}: LinkButtonProps) {
  return (
    <Link className={buttonClassName(variant, className)} {...rest}>
      {children}
    </Link>
  );
}
