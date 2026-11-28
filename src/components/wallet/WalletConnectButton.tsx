"use client";

import { ChevronDown, Loader2, Wallet } from "lucide-react";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import { WalletMenuContent } from "@/components/wallet/WalletMenuContent";
import { Button, type ButtonProps } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useDisplayIdentity } from "@/hooks/useDisplayIdentity";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { cn } from "@/lib/utils/cn";

/**
 * Header wallet control: Connect → Connecting/Reconnecting → connected chip
 * (deterministic avatar + short address + balance on wide screens + menu).
 */
export function WalletConnectButton({ className }: { className?: string }) {
  const identity = useWalletIdentity();
  const display = useDisplayIdentity();
  const { openConnectModal } = useWalletUi();

  if (identity.networkState === "connecting" || identity.networkState === "reconnecting") {
    return (
      <Button variant="secondary" size="sm" pill disabled className={cn("h-9 px-4", className)}>
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        {identity.networkState === "connecting" ? "Connecting…" : "Reconnecting…"}
      </Button>
    );
  }

  if (!identity.isConnected || !identity.address) {
    return (
      <Button variant="primary" size="sm" pill onClick={openConnectModal} className={cn("h-9 px-4", className)}>
        <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Connect</span>
        <span className="hidden sm:inline">Wallet</span>
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Wallet menu for ${display.primaryLabel}`}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-surface pl-1 pr-3 font-display text-sm font-medium text-foreground transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-surface-hover",
            !identity.isSupportedNetwork && "ring-1 ring-warning/50",
            className
          )}
        >
          <ProfileAvatar address={identity.address} avatarUri={display.avatarUri} size={28} />
          {identity.balance.formatted !== undefined && identity.isSupportedNetwork ? (
            <span className="hidden tabular-nums text-foreground-secondary xl:inline">
              {identity.balance.formatted} {identity.balance.symbol}
            </span>
          ) : null}
          <span className="max-w-[9rem] truncate">{display.primaryLabel}</span>
          <ChevronDown className="h-3.5 w-3.5 text-foreground-secondary" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <WalletMenuContent align="end" />
    </DropdownMenu>
  );
}

/** Generic "Connect Wallet" call-to-action for pages; hidden once connected. */
export function ConnectWalletAction({
  label = "Connect Wallet",
  ...props
}: Omit<ButtonProps, "onClick" | "children"> & { label?: string }) {
  const { isConnected, networkState } = useWalletIdentity();
  const { openConnectModal } = useWalletUi();
  if (isConnected) return null;
  const busy = networkState === "connecting" || networkState === "reconnecting";

  return (
    <Button variant="primary" onClick={openConnectModal} disabled={busy} {...props}>
      {busy ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        <Wallet className="h-4 w-4" aria-hidden="true" />
      )}
      {busy ? "Connecting…" : label}
    </Button>
  );
}
