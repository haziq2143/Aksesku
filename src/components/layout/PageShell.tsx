import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeftIcon } from "@/components/ui";

type PageWidth = "form" | "reading" | "list" | "default" | "wide";

const WIDTH_CLASS: Record<PageWidth, string> = {
  form: "max-w-2xl",
  reading: "max-w-3xl",
  list: "max-w-4xl",
  default: "max-w-6xl",
  wide: "max-w-[1380px]",
};

export function PageShell({
  children,
  width = "default",
  className = "",
}: {
  children: ReactNode;
  width?: PageWidth;
  className?: string;
}) {
  return (
    <div
      className={`mx-auto w-full min-w-0 ${WIDTH_CLASS[width]} space-y-6 overflow-x-clip px-4 py-6 sm:px-6 lg:py-8 ${className}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  className = "",
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5 ${className}`}
    >
      <div className="space-y-1.5">
        <h1 className="font-display text-2xl font-bold leading-tight text-ink">
          {title}
        </h1>
        {description && (
          <p className="max-w-prose text-base text-ink-muted">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function BackLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2.5 text-base font-bold text-primary hover:bg-primary-tint"
    >
      <ChevronLeftIcon size={18} />
      <span>{children}</span>
    </Link>
  );
}
