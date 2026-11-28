"use client";

import { ChevronDown, Loader2 } from "lucide-react";
import { APP_CONFIG } from "@/config/app";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import { WalletAvatar } from "@/components/wallet/WalletAvatar";
import { WalletMenuContent } from "@/components/wallet/WalletMenuContent";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useDisplayIdentity } from "@/hooks/useDisplayIdentity";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { cn } from "@/lib/utils/cn";

interface ProfileSidebarPreviewProps {
  collapsed?: boolean;
}

const ROW_CLASS =
  "group flex w-full cursor-pointer items-center gap-3.5 rounded-[var(--radius-card)] text-left transition-colors duration-150 hover:bg-surface/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-surface/70";

/**
 * Lens-style sidebar identity block. Disconnected: welcome + connect.
 * Connected: deterministic avatar, short address (no fabricated username),
 * live status, and the shared wallet/account menu.
 */
export function ProfileSidebarPreview({ collapsed = false }: ProfileSidebarPreviewProps) {
  const identity = useWalletIdentity();
  const { openConnectModal } = useWalletUi();
  const display = useDisplayIdentity();
  const padding = collapsed ? "justify-center p-1.5" : "justify-center p-1.5 lg:justify-start lg:p-2";
  const showText = !collapsed;
  const busy = identity.networkState === "connecting" || identity.networkState === "reconnecting";

  if (!identity.isConnected || !identity.address) {
    return (
      <button
        type="button"
        onClick={openConnectModal}
        disabled={busy}
        className={cn(ROW_CLASS, padding, "disabled:cursor-wait")}
        aria-label="Connect wallet"
      >
        <span className="rounded-full ring-4 ring-primary-muted/60">
          <WalletAvatar size={46} />
        </span>
        {showText ? (
          <span className="hidden min-w-0 flex-1 lg:block">
            <span className="block text-[13px] text-foreground-secondary">Welcome to {APP_CONFIG.name}</span>
            <span className="flex items-center gap-1.5 font-display text-[16px] font-semibold leading-tight text-primary-soft">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
              {busy
                ? identity.networkState === "connecting"
                  ? "Connecting…"
                  : "Reconnecting…"
                : "Connect wallet"}
            </span>
          </span>
        ) : null}
      </button>
    );
  }

  const onFuji = identity.isSupportedNetwork;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(ROW_CLASS, padding)}
          aria-label={`Account menu for ${display.primaryLabel}`}
        >
          <span className="relative rounded-full ring-4 ring-primary-muted/60">
            <ProfileAvatar address={identity.address} avatarUri={display.avatarUri} size={46} />
            <span
              aria-hidden="true"
              className={cn(
                "absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-background",
                onFuji ? "bg-success" : "bg-warning"
              )}
            />
          </span>
          {showText ? (
            <>
              <span className="hidden min-w-0 flex-1 lg:block">
                <span className="block truncate font-display text-[15px] font-semibold leading-tight text-foreground">
                  {display.primaryLabel}
                </span>
                <span
                  className={cn(
                    "mt-0.5 block text-[12px]",
                    onFuji ? "text-foreground-secondary" : "text-warning"
                  )}
                >
                  {!onFuji
                    ? "Wrong network"
                    : display.username
                      ? display.secondaryLabel
                      : display.canCreateProfile
                        ? "Create your profile"
                        : "Connected · Fuji"}
                </span>
              </span>
              <ChevronDown
                className="hidden h-4 w-4 shrink-0 text-foreground-secondary transition-transform duration-150 group-data-[state=open]:rotate-180 lg:block"
                aria-hidden="true"
              />
            </>
          ) : null}
        </button>
      </DropdownMenuTrigger>
      <WalletMenuContent align="start" side={collapsed ? "right" : "bottom"} />
    </DropdownMenu>
  );
}
