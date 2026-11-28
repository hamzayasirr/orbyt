import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

interface ContextSectionProps {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Lens-style right-column section: bold display heading followed by content,
 * without wrapping everything in a heavy card.
 */
export function ContextSection({
  title,
  action,
  children,
  className,
}: ContextSectionProps) {
  return (
    <section className={cn("space-y-4", className)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-[19px] font-semibold tracking-[-0.01em] text-foreground">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Compact rounded chip used for topic-like lists in the right column. */
export function ContextChip({
  children,
  tone = "default",
}: {
  children: ReactNode;
  tone?: "default" | "accent";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-display text-[13px] font-medium",
        tone === "accent"
          ? "bg-primary-muted text-primary-soft"
          : "bg-surface text-foreground"
      )}
    >
      {children}
    </span>
  );
}
