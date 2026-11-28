"use client";

import { AlertCircle, RefreshCw } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrbtBalance } from "@/hooks/useOrbytToken";
import { cn } from "@/lib/utils/cn";

interface OrbtBalanceProps {
  size?: "sm" | "md" | "lg";
  showRefresh?: boolean;
  className?: string;
}

const VALUE_CLASS = {
  sm: "text-sm",
  md: "text-2xl tracking-[-0.02em]",
  lg: "text-[34px] leading-none tracking-[-0.03em] sm:text-[40px]",
} as const;

const SKELETON_CLASS = { sm: "h-4 w-20", md: "h-7 w-32", lg: "h-10 w-44" } as const;

/**
 * Live ORBT balance. Shows "Not available" (never a fake 0) when the token is
 * unconfigured or invalid; a real 0 only when the contract reports 0.
 */
export function OrbtBalance({ size = "sm", showRefresh = false, className }: OrbtBalanceProps) {
  const orbt = useOrbtBalance();
  const unavailable =
    orbt.tokenStatus === "unconfigured" ||
    orbt.tokenStatus === "no_contract" ||
    orbt.tokenStatus === "mismatch";

  return (
    <div className={cn("flex items-center gap-2", className)}>
      {unavailable ? (
        <span className="text-sm text-muted">Not available yet</span>
      ) : orbt.isLoading ? (
        <Skeleton className={SKELETON_CLASS[size]} />
      ) : orbt.isError || orbt.formatted === undefined ? (
        <span className="inline-flex items-center gap-1.5 text-sm text-destructive">
          <AlertCircle className="h-4 w-4" aria-hidden="true" />
          Balance unavailable
        </span>
      ) : (
        <span className={cn("font-display font-semibold tabular-nums text-foreground", VALUE_CLASS[size])}>
          {orbt.formatted} <span className="text-foreground-secondary">{orbt.symbol}</span>
        </span>
      )}

      {showRefresh && !unavailable ? (
        <button
          type="button"
          onClick={() => void orbt.refetch()}
          disabled={orbt.isFetching}
          aria-label="Refresh ORBT balance"
          title="Refresh balance"
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait"
        >
          <RefreshCw className={cn("h-4 w-4", orbt.isFetching && "animate-spin")} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
