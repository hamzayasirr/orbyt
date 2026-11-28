import Link from "next/link";
import { APP_CONFIG } from "@/config/app";
import { cn } from "@/lib/utils/cn";

interface BrandMarkProps {
  compact?: boolean;
  className?: string;
}

/**
 * Original orbital ORBYT brand mark (planet + tilted orbit ring) using
 * centralized app metadata and semantic color tokens.
 */
export function BrandMark({ compact = false, className }: BrandMarkProps) {
  return (
    <Link
      href="/"
      className={cn(
        "group inline-flex items-center gap-2.5 rounded-[var(--radius-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
      aria-label={`${APP_CONFIG.name} home`}
    >
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0 text-primary transition-transform duration-300 ease-out group-hover:rotate-[20deg]"
      >
        <circle cx="16" cy="16" r="6.5" fill="currentColor" />
        <ellipse
          cx="16"
          cy="16"
          rx="14"
          ry="5.5"
          transform="rotate(-28 16 16)"
          stroke="currentColor"
          strokeWidth="2"
          opacity="0.55"
        />
        <circle cx="27.4" cy="10" r="2.2" fill="currentColor" />
      </svg>

      {!compact ? (
        <span className="font-display text-[19px] font-bold tracking-[0.06em] text-foreground">
          {APP_CONFIG.name}
        </span>
      ) : null}
    </Link>
  );
}
