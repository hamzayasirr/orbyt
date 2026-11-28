"use client";

import { AlertCircle, Loader2, Repeat } from "lucide-react";
import { useDisconnect } from "wagmi";
import { ACTIVE_CHAIN } from "@/config/chains";
import { Button } from "@/components/ui/button";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { isCoreConnector } from "@/lib/blockchain/wallets";
import { cn } from "@/lib/utils/cn";

/**
 * User-initiated Fuji switch with failure handling and manual instructions.
 * wagmi's injected connector automatically offers to add Fuji (EIP-3085)
 * when the wallet does not know the network yet (error 4902).
 */
export function NetworkSwitchPanel({ className }: { className?: string }) {
  const { switchToFuji, isSwitching, switchError } = useWalletUi();
  const { connector } = useWalletIdentity();
  const disconnect = useDisconnect();
  const isCore = isCoreConnector(connector);

  return (
    <div className={cn("space-y-4", className)}>
      <Button
        variant="primary"
        size="lg"
        className="w-full"
        onClick={switchToFuji}
        disabled={isSwitching}
        aria-busy={isSwitching}
      >
        {isSwitching ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Confirm in your wallet…
          </>
        ) : (
          <>
            <Repeat className="h-4 w-4" aria-hidden="true" />
            Switch to Fuji
          </>
        )}
      </Button>

      {switchError ? (
        <div role="alert" className="space-y-3 rounded-[var(--radius-card)] bg-surface p-4 text-xs">
          <p className="flex items-start gap-2 text-destructive">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {switchError}
          </p>
          {isCore ? (
            <p className="leading-relaxed text-foreground-secondary">
              <span className="font-semibold text-foreground">Using Core?</span> Turn on{" "}
              <span className="text-foreground">Testnet Mode</span> in Core&apos;s settings, then
              select Avalanche Fuji (C-Chain).
            </p>
          ) : null}
          <div>
            <p className="mb-1.5 font-display font-semibold text-foreground">
              Add the network manually
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-foreground-secondary">
              <dt>Network</dt>
              <dd className="text-foreground">{ACTIVE_CHAIN.name}</dd>
              <dt>RPC URL</dt>
              <dd className="break-all font-mono text-foreground">
                {ACTIVE_CHAIN.rpcUrls.public.http[0]}
              </dd>
              <dt>Chain ID</dt>
              <dd className="font-mono text-foreground">{ACTIVE_CHAIN.id}</dd>
              <dt>Symbol</dt>
              <dd className="text-foreground">{ACTIVE_CHAIN.nativeCurrency.symbol}</dd>
              <dt>Explorer</dt>
              <dd className="break-all text-foreground">
                {ACTIVE_CHAIN.blockExplorers.default.url}
              </dd>
            </dl>
          </div>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => disconnect.mutate()}
        className="w-full cursor-pointer text-center text-xs font-medium text-foreground-secondary transition-colors hover:text-foreground"
      >
        Disconnect wallet
      </button>
    </div>
  );
}
