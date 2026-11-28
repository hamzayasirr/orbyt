"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { APP_CONFIG } from "@/config/app";
import { ACTIVE_CHAIN } from "@/config/chains";
import { AssetIcon } from "@/components/wallet/AssetIcon";
import { OrbtBalance } from "@/components/wallet/OrbtBalance";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import { WalletBalance } from "@/components/wallet/WalletBalance";
import { ConnectWalletAction } from "@/components/wallet/WalletConnectButton";
import { useDisplayIdentity } from "@/hooks/useDisplayIdentity";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { cn } from "@/lib/utils/cn";

/** Compact right-column wallet card: connect prompt or live summary. */
export function WalletSummary() {
  const identity = useWalletIdentity();
  const display = useDisplayIdentity();

  if (!identity.isConnected || !identity.address) {
    return (
      <article className="relative overflow-hidden rounded-[var(--radius-panel)] bg-surface p-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-primary/10 blur-2xl"
        />
        <h3 className="relative font-display text-lg font-semibold leading-snug text-foreground">
          Bring your wallet
        </h3>
        <p className="relative mt-1.5 text-[13px] leading-relaxed text-foreground-secondary">
          Your wallet is your {APP_CONFIG.name} identity — own your profile, receive tips and
          earn from bounties.
        </p>
        <ConnectWalletAction size="md" pill className="relative mt-4 w-full" />
      </article>
    );
  }

  const onFuji = identity.isSupportedNetwork;

  return (
    <article className="rounded-[var(--radius-panel)] bg-surface p-5">
      <div className="flex items-center gap-3">
        <ProfileAvatar address={identity.address} avatarUri={display.avatarUri} size={36} />
        <div className="min-w-0 flex-1">
          <p className="font-display text-sm font-semibold text-foreground">
            {display.primaryLabel}
          </p>
          <p
            className={cn(
              "inline-flex items-center gap-1.5 text-[11px] font-medium",
              onFuji ? "text-success" : "text-warning"
            )}
          >
            <span
              aria-hidden="true"
              className={cn("h-1.5 w-1.5 rounded-full", onFuji ? "bg-success" : "bg-warning")}
            />
            {onFuji ? ACTIVE_CHAIN.shortName : "Wrong network"}
          </p>
        </div>
      </div>
      <dl className="mt-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <dt className="flex items-center gap-2 text-[13px] text-foreground-secondary">
            <AssetIcon asset="ORBT" size={20} />
            ORBT
          </dt>
          <dd>
            <OrbtBalance size="sm" />
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="flex items-center gap-2 text-[13px] text-foreground-secondary">
            <AssetIcon asset="AVAX" size={20} />
            AVAX
          </dt>
          <dd>
            <WalletBalance size="sm" />
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-[11px] text-muted">Testnet assets · no real value</p>
      <Link
        href="/wallet"
        className="mt-4 inline-flex items-center gap-1.5 font-display text-sm font-semibold text-primary-soft transition-colors hover:text-primary"
      >
        Open wallet
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </article>
  );
}
