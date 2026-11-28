"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { useConnect, useConnectors, type Connector } from "wagmi";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Loader2,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { APP_CONFIG } from "@/config/app";
import { ACTIVE_CHAIN } from "@/config/chains";
import { BrandMark } from "@/components/layout/BrandMark";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { NetworkSwitchPanel } from "@/components/wallet/NetworkSwitchPanel";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { getConnectErrorMessage } from "@/lib/blockchain/errors";
import {
  GENERIC_INJECTED_CONNECTOR_ID,
  KNOWN_WALLETS,
  matchKnownWallet,
} from "@/lib/blockchain/wallets";
import { staggerContainer, staggerItem } from "@/lib/motion";
import { cn } from "@/lib/utils/cn";

interface WalletRow {
  key: string;
  name: string;
  description: string;
  icon?: string;
  connector?: Connector;
  installUrl?: string;
  recommended?: boolean;
}

function useHasLegacyInjectedProvider(): boolean {
  const [has, setHas] = useState(false);
  useEffect(() => {
    const eth = (window as unknown as { ethereum?: unknown }).ethereum;
    // Read once after mount (browser-only API); avoids SSR access.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHas(Boolean(eth));
  }, []);
  return has;
}

/**
 * Reusable wallet connection modal (opened via useWalletUi().openConnectModal).
 * Wallet availability comes from real EIP-6963 announcements; nothing is
 * shown as installed unless the browser actually exposes it.
 */
export function WalletConnectModal() {
  const { isConnectModalOpen, setConnectModalOpen } = useWalletUi();
  const identity = useWalletIdentity();
  const connectors = useConnectors();
  const connect = useConnect();
  const hasLegacyProvider = useHasLegacyInjectedProvider();
  const [lastError, setLastError] = useState<string | null>(null);

  const { isConnected, isSupportedNetwork } = identity;

  // Close automatically once the connection is confirmed on Fuji.
  useEffect(() => {
    if (isConnectModalOpen && isConnected && isSupportedNetwork) {
      setConnectModalOpen(false);
    }
  }, [isConnectModalOpen, isConnected, isSupportedNetwork, setConnectModalOpen]);

  const rows = useMemo<WalletRow[]>(() => {
    const discovered = connectors.filter(
      (c) => c.type === "injected" && c.id !== GENERIC_INJECTED_CONNECTOR_ID
    );
    const result: WalletRow[] = KNOWN_WALLETS.map((wallet) => {
      const connector = discovered.find((c) => matchKnownWallet(c)?.id === wallet.id);
      return {
        key: wallet.id,
        name: wallet.name,
        description: wallet.description,
        icon: connector?.icon,
        connector,
        installUrl: connector ? undefined : wallet.installUrl,
        recommended: wallet.id === "core",
      };
    });

    for (const connector of discovered) {
      if (matchKnownWallet(connector)) continue;
      result.push({
        key: connector.uid,
        name: connector.name,
        description: "Detected in this browser",
        icon: connector.icon,
        connector,
      });
    }

    // Legacy wallets that do not support EIP-6963 discovery.
    if (discovered.length === 0 && hasLegacyProvider) {
      const generic = connectors.find((c) => c.id === GENERIC_INJECTED_CONNECTOR_ID);
      if (generic) {
        result.push({
          key: generic.uid,
          name: "Browser wallet",
          description: "Detected in this browser",
          connector: generic,
        });
      }
    }
    return result;
  }, [connectors, hasLegacyProvider]);

  const pendingConnector = connect.isPending ? connect.variables?.connector : undefined;
  const pendingUid =
    pendingConnector && "uid" in pendingConnector ? pendingConnector.uid : undefined;

  function handleConnect(connector: Connector) {
    if (connect.isPending) return; // prevent duplicate wallet requests
    setLastError(null);
    connect.mutate(
      { connector },
      { onError: (error) => setLastError(getConnectErrorMessage(error)) }
    );
  }

  function handleOpenChange(open: boolean) {
    setConnectModalOpen(open);
    if (!open) {
      setLastError(null);
      connect.reset();
    }
  }

  const showSwitchStep = isConnected && !isSupportedNetwork;
  const noWalletsInstalled = rows.every((row) => !row.connector);

  return (
    <Dialog open={isConnectModalOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-[420px] p-0">
        <div className="px-6 pb-2 pt-6">
          <BrandMark className="pointer-events-none" />
        </div>

        {showSwitchStep ? (
          <div className="px-6 pb-6 pt-3">
            <DialogTitle className="text-xl">Switch to Avalanche Fuji</DialogTitle>
            <DialogDescription className="mt-1.5">
              Your wallet is connected, but {APP_CONFIG.name} currently runs on the
              Avalanche Fuji test network.
            </DialogDescription>
            <NetworkSwitchPanel className="mt-5" />
          </div>
        ) : (
          <>
            <div className="px-6 pt-3">
              <DialogTitle className="text-xl">Connect your wallet</DialogTitle>
              <DialogDescription className="mt-1.5">
                Your wallet is your {APP_CONFIG.name} identity. Connecting shares only your
                public address — no transaction, no fees.
              </DialogDescription>
            </div>

            <motion.ul
              variants={staggerContainer}
              initial="hidden"
              animate="visible"
              className="mt-5 space-y-2 px-4"
            >
              {rows.map((row) => {
                const isPendingRow = Boolean(row.connector && pendingUid === row.connector.uid);
                const disabled = connect.isPending && !isPendingRow;

                return (
                  <motion.li key={row.key} variants={staggerItem}>
                    {row.connector ? (
                      <button
                        type="button"
                        onClick={() => handleConnect(row.connector as Connector)}
                        disabled={disabled || isPendingRow}
                        aria-busy={isPendingRow}
                        className={cn(
                          "group flex w-full cursor-pointer items-center gap-3.5 rounded-[var(--radius-card)] bg-surface px-3.5 py-3 text-left transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
                          disabled && "opacity-50",
                          isPendingRow && "ring-1 ring-primary/50"
                        )}
                      >
                        <WalletIcon icon={row.icon} name={row.name} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 font-display text-[15px] font-semibold text-foreground">
                            {row.name}
                            {row.recommended ? (
                              <span className="rounded-full bg-primary-muted px-2 py-0.5 text-[10px] font-semibold text-primary-soft">
                                Recommended
                              </span>
                            ) : null}
                          </span>
                          <span className="block text-xs text-foreground-secondary">
                            {isPendingRow ? "Approve the request in your wallet…" : row.description}
                          </span>
                        </span>
                        {isPendingRow ? (
                          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-label="Connecting" />
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Installed
                          </span>
                        )}
                      </button>
                    ) : (
                      <a
                        href={row.installUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex w-full items-center gap-3.5 rounded-[var(--radius-card)] border border-dashed border-border px-3.5 py-3 transition-colors duration-150 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <WalletIcon name={row.name} muted />
                        <span className="min-w-0 flex-1">
                          <span className="block font-display text-[15px] font-semibold text-foreground-secondary">
                            {row.name}
                          </span>
                          <span className="block text-xs text-muted">Not detected</span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-display text-xs font-semibold text-primary-soft">
                          Install
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </a>
                    )}
                  </motion.li>
                );
              })}
            </motion.ul>

            <div className="px-6 pb-6">
              {lastError ? (
                <p
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-[var(--radius-button)] bg-destructive-muted px-3 py-2.5 text-xs text-destructive"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {lastError}
                </p>
              ) : null}

              {noWalletsInstalled ? (
                <p className="mt-4 text-xs leading-relaxed text-foreground-secondary">
                  No browser wallet was detected. Install Core or MetaMask, then reload this page.
                </p>
              ) : null}

              <div className="mt-5 space-y-2 border-t border-border-subtle pt-4 text-xs text-foreground-secondary">
                <div className="flex items-center justify-between gap-3">
                  <span>Network</span>
                  <span className="inline-flex items-center gap-1.5 font-display font-medium text-foreground">
                    <span className="h-1.5 w-1.5 rounded-full bg-warning" aria-hidden="true" />
                    {ACTIVE_CHAIN.name} · Testnet
                  </span>
                </div>
                <p className="flex items-start gap-2 text-muted">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                  {APP_CONFIG.name} will never ask for your seed phrase or private key.
                </p>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function WalletIcon({ icon, name, muted = false }: { icon?: string; name: string; muted?: boolean }) {
  if (icon) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- wallet-provided EIP-6963 data URI icon
      <img src={icon} alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-[10px]" />
    );
  }
  return (
    <span
      aria-hidden="true"
      title={name}
      className={cn(
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]",
        muted ? "bg-surface text-muted" : "bg-primary-muted text-primary-soft"
      )}
    >
      <Wallet className="h-4 w-4" />
    </span>
  );
}
