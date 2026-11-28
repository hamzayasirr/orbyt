"use client";

import { AlertCircle, RefreshCw } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { cn } from "@/lib/utils/cn";

interface WalletBalanceProps {
  size?: "sm" | "md" | "lg";
  showRefresh?: boolean;
  className?: string;
}

const VALUE_CLASS = {
  sm: "text-sm",
  md: "text-2xl tracking-[-0.02em]",
  lg: "text-[34px] leading-none tracking-[-0.03em] sm:text-[40px]",
} as const;

const SKELETON_CLASS = {
  sm: "h-4 w-20",
  md: "h-7 w-32",
  lg: "h-10 w-44",
} as const;

/**
 * Live Fuji AVAX balance of the connected account. Distinguishes loading,
 * RPC failure ("unavailable") and an actual zero balance. Testnet only.
 */
export function WalletBalance({ size = "sm", showRefresh = false, className }: WalletBalanceProps) {
  const { balance, isConnected } = useWalletIdentity();
  if (!isConnected) return null;

  return (
    <div className={cn("flex items-center gap-2", className)}>
      {balance.isLoading ? (
        <Skeleton className={SKELETON_CLASS[size]} />
      ) : balance.isError || balance.formatted === undefined ? (
        <span className="inline-flex items-center gap-1.5 text-sm text-destructive">
          <AlertCircle className="h-4 w-4" aria-hidden="true" />
          Balance unavailable
        </span>
      ) : (
        <span
          className={cn(
            "font-display font-semibold tabular-nums text-foreground",
            VALUE_CLASS[size]
          )}
        >
          {balance.formatted}{" "}
          <span className="text-foreground-secondary">{balance.symbol}</span>
        </span>
      )}

      {showRefresh ? (
        <button
          type="button"
          onClick={() => void balance.refetch()}
          disabled={balance.isFetching}
          aria-label="Refresh balance"
          title="Refresh balance"
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait"
        >
          <RefreshCw
            className={cn("h-4 w-4", balance.isFetching && "animate-spin")}
            aria-hidden="true"
          />
        </button>
      ) : null}
    </div>
  );
}
