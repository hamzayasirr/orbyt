"use client";

import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  Droplets,
  ExternalLink,
  Info,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { APP_CONFIG } from "@/config/app";
import { ACTIVE_CHAIN, getExplorerAddressUrl, getExplorerTokenUrl } from "@/config/chains";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { AssetIcon } from "@/components/wallet/AssetIcon";
import { OrbtBalance } from "@/components/wallet/OrbtBalance";
import { TokenActivity } from "@/components/wallet/TokenActivity";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import { WalletBalance } from "@/components/wallet/WalletBalance";
import { ConnectWalletAction } from "@/components/wallet/WalletConnectButton";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCopyToClipboard } from "@/hooks/useCopyToClipboard";
import { TOKEN_STATUS_MESSAGE, useOrbytTokenContract } from "@/hooks/useOrbytToken";
import { useDisplayIdentity } from "@/hooks/useDisplayIdentity";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { cn } from "@/lib/utils/cn";

function FaucetButton({ variant = "secondary" }: { variant?: "primary" | "secondary" }) {
  return (
    <Button variant={variant} size="md" pill asChild>
      <a href={ACTIVE_CHAIN.faucetUrl} target="_blank" rel="noopener noreferrer">
        <Droplets className="h-4 w-4" aria-hidden="true" />
        Get Test AVAX
      </a>
    </Button>
  );
}

/** Real wallet information only: address, live Fuji AVAX balance, receive. */
export function WalletDashboard() {
  const identity = useWalletIdentity();
  const display = useDisplayIdentity();
  const { setReceiveModalOpen, setSendModalOpen } = useWalletUi();
  const token = useOrbytTokenContract();
  const { copy, copied } = useCopyToClipboard();

  if (identity.networkState === "reconnecting" || identity.networkState === "connecting") {
    return (
      <div className="space-y-4 rounded-[var(--radius-panel)] bg-sidebar p-6">
        <Skeleton className="h-10 w-10 rounded-full" />
        <Skeleton className="h-12 w-56" />
        <Skeleton className="h-9 w-72" />
      </div>
    );
  }

  if (!identity.isConnected || !identity.address) {
    return (
      <section className="relative overflow-hidden rounded-[var(--radius-panel)] bg-sidebar px-6 py-14 text-center sm:px-10">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-0 h-48 w-48 -translate-x-1/2 -translate-y-1/3 rounded-full bg-primary/15 blur-3xl"
        />
        <span className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-[20px] bg-primary-muted text-primary-soft">
          <Wallet className="h-7 w-7" aria-hidden="true" />
        </span>
        <h2 className="relative mt-5 font-display text-2xl font-semibold tracking-tight text-foreground">
          Connect your wallet
        </h2>
        <p className="relative mx-auto mt-2 max-w-md text-sm leading-relaxed text-foreground-secondary">
          See your AVAX and ORBT balances on Avalanche Fuji, send and receive tokens, and manage the wallet that powers your{" "}
          {APP_CONFIG.name} identity.
        </p>
        <div className="relative mt-6 flex flex-wrap items-center justify-center gap-3">
          <ConnectWalletAction size="lg" pill />
          <FaucetButton />
        </div>
        <p className="relative mx-auto mt-6 flex max-w-sm items-start justify-center gap-2 text-xs text-muted">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
          {APP_CONFIG.name} never asks for your seed phrase or private key.
        </p>
      </section>
    );
  }

  const address = identity.address;
  const onFuji = identity.isSupportedNetwork;
  const showFundingNotice = identity.balance.isZero && !identity.balance.isError;
  const canSend = onFuji && token.isReady;

  return (
    <div className="space-y-5">
      {/* Portfolio header */}
      <section className="rounded-[var(--radius-panel)] bg-sidebar p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <ProfileAvatar address={address} avatarUri={display.avatarUri} size={40} />
            <div className="min-w-0">
              <p className="truncate font-display text-base font-semibold text-foreground">{display.primaryLabel}</p>
              <p className="truncate text-xs text-foreground-secondary">
                {display.username ? `${identity.shortAddress} · ` : ""}
                {identity.walletName ?? "Browser wallet"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void copy(address)}
              aria-label="Copy wallet address"
              title="Copy address"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {copied ? <Check className="h-4 w-4 text-success" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-display text-xs font-semibold",
              onFuji ? "bg-success-muted text-success" : "bg-warning-muted text-warning"
            )}
          >
            <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", onFuji ? "bg-success" : "bg-warning")} />
            {onFuji ? `${ACTIVE_CHAIN.name} · Testnet` : `Wrong network (chain ${identity.chainId})`}
          </span>
        </div>

        {/* Separate balances: never summed, no fiat values */}
        <div className="mt-7 grid gap-6 sm:grid-cols-2">
          <div>
            <p className="flex items-center gap-2 text-sm text-foreground-secondary">
              <AssetIcon asset="ORBT" size={18} />
              ORBT balance
            </p>
            <OrbtBalance size="lg" showRefresh className="mt-2" />
          </div>
          <div>
            <p className="flex items-center gap-2 text-sm text-foreground-secondary">
              <AssetIcon asset="AVAX" size={18} />
              AVAX balance
            </p>
            <WalletBalance size="lg" showRefresh className="mt-2" />
          </div>
        </div>
        <p className="mt-3 text-xs text-muted">Testnet assets · no real monetary value</p>

        <div className="mt-7 flex flex-wrap gap-2">
          <Button
            variant="primary"
            size="md"
            pill
            disabled={!canSend}
            title={!canSend ? (onFuji ? "ORBT is not available yet" : "Switch to Fuji to send") : undefined}
            onClick={() => setSendModalOpen(true)}
          >
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            Send ORBT
          </Button>
          <Button variant="secondary" size="md" pill onClick={() => setReceiveModalOpen(true)}>
            <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
            Receive
          </Button>
          <FaucetButton />
          <Button variant="secondary" size="md" pill asChild>
            <a href={getExplorerAddressUrl(address)} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Wallet on Explorer
            </a>
          </Button>
        </div>
      </section>

      {/* Zero-AVAX funding notice */}
      {showFundingNotice ? (
        <section className="rounded-[var(--radius-panel)] border border-primary/25 bg-primary-muted/40 p-5">
          <div className="flex items-start gap-3">
            <Droplets className="mt-0.5 h-5 w-5 shrink-0 text-primary-soft" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-base font-semibold text-foreground">Your wallet has no test AVAX yet</h2>
              <p className="mt-1 text-sm leading-relaxed text-foreground-secondary">
                Test AVAX pays network fees (including ORBT transfers) while {APP_CONFIG.name} is on testnet. It&apos;s
                free and has no real value. Copy your address, request some from the official faucet, then refresh.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <FaucetButton variant="primary" />
                <Button variant="secondary" size="md" pill onClick={() => void copy(address)}>
                  {copied ? <Check className="h-4 w-4 text-success" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                  {copied ? "Copied" : "Copy address"}
                </Button>
                <Button variant="ghost" size="md" pill onClick={() => void identity.balance.refetch()} disabled={identity.balance.isFetching}>
                  Refresh balance
                </Button>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Assets */}
      <section className="rounded-[var(--radius-panel)] bg-sidebar p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-foreground">Assets</h2>
          <span className="text-xs text-muted">{ACTIVE_CHAIN.shortName}</span>
        </div>
        <ul className="mt-3 space-y-1">
          <li className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] px-2 py-2.5 transition-colors hover:bg-surface">
            <div className="flex min-w-0 items-center gap-3">
              <AssetIcon asset="ORBT" size={40} />
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold text-foreground">ORBYT</p>
                <p className="truncate text-xs text-foreground-secondary">
                  ORBT · ERC-20 testnet token
                  {token.address && token.isReady ? (
                    <>
                      {" · "}
                      <a
                        href={getExplorerTokenUrl(token.address)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 underline-offset-2 hover:text-foreground hover:underline"
                      >
                        Contract
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </>
                  ) : null}
                </p>
              </div>
            </div>
            <OrbtBalance size="sm" />
          </li>
          <li className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] px-2 py-2.5 transition-colors hover:bg-surface">
            <div className="flex items-center gap-3">
              <AssetIcon asset="AVAX" size={40} />
              <div>
                <p className="font-display text-sm font-semibold text-foreground">{ACTIVE_CHAIN.nativeCurrency.name}</p>
                <p className="text-xs text-foreground-secondary">{ACTIVE_CHAIN.nativeCurrency.symbol} · Native gas asset</p>
              </div>
            </div>
            <WalletBalance size="sm" />
          </li>
        </ul>
        {!token.isReady && token.status !== "loading" ? (
          <p className="mt-3 flex items-start gap-2 rounded-[var(--radius-button)] bg-surface px-3 py-2.5 text-xs text-foreground-secondary">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {TOKEN_STATUS_MESSAGE[token.status as keyof typeof TOKEN_STATUS_MESSAGE]}
          </p>
        ) : null}
      </section>

      <TokenActivity enabled={token.isReady} />

      <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-muted">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Balances and activity are read live from {ACTIVE_CHAIN.name}. No fiat values are shown for testnet assets.
      </p>
    </div>
  );
}
