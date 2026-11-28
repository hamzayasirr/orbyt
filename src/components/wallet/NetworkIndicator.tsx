"use client";

import { Loader2 } from "lucide-react";
import { ACTIVE_CHAIN } from "@/config/chains";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { cn } from "@/lib/utils/cn";

interface NetworkIndicatorProps {
  compact?: boolean;
  className?: string;
}

const APP_TARGET_NOTE = `App network: ${ACTIVE_CHAIN.name} (no wallet connected)`;

/**
 * Reflects the wallet's actual network. When disconnected it shows Fuji as
 * the app's target network (grey dot, not an active connection). On an
 * unsupported network it becomes a "Switch to Fuji" action.
 */
export function NetworkIndicator({ compact = false, className }: NetworkIndicatorProps) {
  const { networkState } = useWalletIdentity();
  const { switchToFuji, isSwitching } = useWalletUi();
  const base =
    "inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-3 font-display text-xs font-medium transition-colors duration-150";

  if (
    networkState === "wrong_network" ||
    networkState === "switch_failed" ||
    networkState === "switching"
  ) {
    return (
      <button
        type="button"
        onClick={switchToFuji}
        disabled={isSwitching}
        className={cn(
          base,
          "cursor-pointer bg-warning-muted text-warning hover:bg-warning/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait",
          className
        )}
      >
        {isSwitching ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <span className="h-2 w-2 rounded-full bg-warning" aria-hidden="true" />
        )}
        {isSwitching ? "Switching…" : compact ? "Switch" : "Wrong network"}
      </button>
    );
  }

  const isLive = networkState === "connected";
  const description = isLive
    ? `Wallet connected to ${ACTIVE_CHAIN.name} (chain ${ACTIVE_CHAIN.id})`
    : APP_TARGET_NOTE;

  return (
    <span className={cn(base, "bg-surface text-foreground", className)} title={description}>
      <span
        aria-hidden="true"
        className={cn("h-2 w-2 rounded-full", isLive ? "bg-success" : "bg-muted")}
      />
      {compact ? "Fuji" : ACTIVE_CHAIN.shortName}
      <span className="sr-only">{description}</span>
    </span>
  );
}
