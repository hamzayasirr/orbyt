"use client";

import Link from "next/link";
import { useDisconnect } from "wagmi";
import {
  ArrowDownLeft,
  Check,
  Copy,
  ExternalLink,
  LogOut,
  Repeat,
  User,
  UserPlus,
  Wallet,
} from "lucide-react";
import { ACTIVE_CHAIN, getExplorerAddressUrl } from "@/config/chains";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import { OrbtBalance } from "@/components/wallet/OrbtBalance";
import { WalletBalance } from "@/components/wallet/WalletBalance";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useCopyToClipboard } from "@/hooks/useCopyToClipboard";
import { useDisplayIdentity } from "@/hooks/useDisplayIdentity";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { cn } from "@/lib/utils/cn";

interface WalletMenuContentProps {
  align?: "start" | "end";
  side?: "top" | "bottom" | "right";
}

/**
 * Connected-wallet dropdown shared by the header button and sidebar identity.
 * Account switching happens inside the wallet; wagmi picks up the change.
 */
export function WalletMenuContent({ align = "end", side = "bottom" }: WalletMenuContentProps) {
  const identity = useWalletIdentity();
  const display = useDisplayIdentity();
  const { setReceiveModalOpen, switchToFuji, isSwitching, setOnboardingOpen } = useWalletUi();
  const disconnect = useDisconnect();
  const { copy, copied } = useCopyToClipboard();

  if (!identity.address) return null;
  const onFuji = identity.isSupportedNetwork;

  return (
    <DropdownMenuContent align={align} side={side}>
      <div className="px-3 pb-3 pt-2.5">
        <div className="flex items-center gap-3">
          <ProfileAvatar address={identity.address} avatarUri={display.avatarUri} size={40} />
          <div className="min-w-0">
            <p className="font-display text-[15px] font-semibold text-foreground">
              {display.primaryLabel}
            </p>
            <p className="text-xs text-foreground-secondary">
              {display.username ? `${display.secondaryLabel} · ` : ""}
              {identity.walletName ?? "Browser wallet"}
            </p>
          </div>
        </div>

        <div className="mt-3 rounded-[var(--radius-card)] bg-surface px-3 py-2.5">
          <p className="text-[11px] text-foreground-secondary">Balances · testnet</p>
          <WalletBalance size="md" showRefresh className="mt-0.5 justify-between" />
          <OrbtBalance size="sm" className="mt-1" />
          <p
            className={cn(
              "mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium",
              onFuji ? "text-success" : "text-warning"
            )}
          >
            <span
              aria-hidden="true"
              className={cn("h-1.5 w-1.5 rounded-full", onFuji ? "bg-success" : "bg-warning")}
            />
            {onFuji ? ACTIVE_CHAIN.name : `Unsupported network (chain ${identity.chainId})`}
          </p>
        </div>
      </div>

      {!onFuji ? (
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            switchToFuji();
          }}
          disabled={isSwitching}
          className="text-warning data-[highlighted]:text-warning"
        >
          <Repeat className="h-4 w-4" aria-hidden="true" />
          {isSwitching ? "Confirm in wallet…" : "Switch to Fuji"}
        </DropdownMenuItem>
      ) : null}

      <DropdownMenuItem
        onSelect={(event) => {
          event.preventDefault();
          void copy(identity.address as string);
        }}
      >
        {copied ? (
          <Check className="h-4 w-4 text-success" aria-hidden="true" />
        ) : (
          <Copy className="h-4 w-4" aria-hidden="true" />
        )}
        {copied ? "Copied" : "Copy address"}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => setReceiveModalOpen(true)}>
        <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
        Receive
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <a href={getExplorerAddressUrl(identity.address)} target="_blank" rel="noopener noreferrer">
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
          View on Explorer
        </a>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <Link href="/wallet">
          <Wallet className="h-4 w-4" aria-hidden="true" />
          Go to Wallet
        </Link>
      </DropdownMenuItem>
      {display.canCreateProfile ? (
        <DropdownMenuItem onSelect={() => setOnboardingOpen(true)} className="text-primary-soft data-[highlighted]:text-primary-soft">
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Create profile
        </DropdownMenuItem>
      ) : (
        <DropdownMenuItem asChild>
          <Link href={display.profileHref}>
            <User className="h-4 w-4" aria-hidden="true" />
            {display.username ? "My profile" : "Profile"}
          </Link>
        </DropdownMenuItem>
      )}

      <DropdownMenuSeparator />
      <DropdownMenuItem tone="destructive" onSelect={() => disconnect.mutate()}>
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Disconnect
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}
