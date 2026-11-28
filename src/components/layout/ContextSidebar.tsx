import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { ACTIVE_CHAIN } from "@/config/chains";
import { ContextSection } from "@/components/layout/ContextSection";
import { cn } from "@/lib/utils/cn";

interface ContextSidebarProps {
  children?: ReactNode;
  className?: string;
}

/**
 * Lens-inspired full-height contextual right column (xl+).
 * Page-specific sections render first, followed by factual network info
 * (no fabricated live statistics).
 */
export function ContextSidebar({ children, className }: ContextSidebarProps) {
  return (
    <aside
      aria-label="Contextual information"
      className={cn(
        "sticky top-0 hidden h-dvh w-[340px] shrink-0 flex-col gap-10 overflow-y-auto overscroll-contain bg-sidebar scrollbar-none px-7 py-8 xl:flex",
        className
      )}
    >
      {children}

      <ContextSection title="Network">
        <article className="relative overflow-hidden rounded-[var(--radius-panel)] bg-surface p-5">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-primary/10 blur-2xl"
          />
          <div className="relative flex items-start justify-between gap-3">
            <span className="font-mono text-[11px] text-foreground-secondary">
              Chain {ACTIVE_CHAIN.id}
            </span>
            <span className="rounded-full bg-warning-muted px-2.5 py-1 font-display text-[11px] font-semibold text-warning">
              Testnet
            </span>
          </div>
          <h3 className="relative mt-3 font-display text-lg font-semibold leading-snug text-foreground">
            {ACTIVE_CHAIN.name}
          </h3>
          <p className="relative mt-1 text-[13px] text-foreground-secondary">
            Native gas: {ACTIVE_CHAIN.nativeCurrency.symbol} · no real monetary value
          </p>
          <div className="relative mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <a
              href={ACTIVE_CHAIN.blockExplorers.default.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-foreground-secondary transition-colors hover:text-foreground"
            >
              Fuji Explorer
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <a
              href={ACTIVE_CHAIN.faucetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-foreground-secondary transition-colors hover:text-foreground"
            >
              Test AVAX Faucet
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </article>
      </ContextSection>

    </aside>
  );
}
