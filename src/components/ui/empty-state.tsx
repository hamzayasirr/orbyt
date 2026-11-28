import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  badge?: string;
  footnote?: string;
  action?: ReactNode;
  className?: string;
}

/**
 * Calm, honest empty state for P0 routes awaiting future feature phases.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  badge,
  footnote,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-[var(--radius-panel)] bg-sidebar px-6 py-12 text-center sm:px-10 sm:py-14",
        className
      )}
    >
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-primary-muted text-primary-soft">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>

      {badge ? (
        <Badge variant="soft" size="sm" className="mb-3">
          {badge}
        </Badge>
      ) : null}

      <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
        {title}
      </h2>

      <p className="mt-2 max-w-md text-sm leading-relaxed text-foreground-secondary">
        {description}
      </p>

      {action ? <div className="mt-6 flex flex-wrap items-center justify-center gap-3">{action}</div> : null}

      {footnote ? (
        <p className="mt-5 max-w-md text-xs leading-relaxed text-muted">
          {footnote}
        </p>
      ) : null}
    </div>
  );
}
