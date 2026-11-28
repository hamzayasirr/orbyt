"use client";

import { useState } from "react";
import { useWatchAsset } from "wagmi";
import { Check, Copy, ExternalLink, Info, PlusCircle } from "lucide-react";
import { ACTIVE_CHAIN, getExplorerAddressUrl, getExplorerTokenUrl } from "@/config/chains";
import { ORBYT_TOKEN } from "@/config/token";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { AssetIcon } from "@/components/wallet/AssetIcon";
import { WalletAvatar } from "@/components/wallet/WalletAvatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCopyToClipboard } from "@/hooks/useCopyToClipboard";
import { useOrbytTokenContract } from "@/hooks/useOrbytToken";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { shortenAddress } from "@/lib/blockchain/format";

/**
 * Receive AVAX and ORBT on Fuji. Shows the connected WALLET address to share,
 * and separately the ORBT TOKEN CONTRACT address (for importing only).
 */
export function ReceiveModal() {
  const { isReceiveModalOpen, setReceiveModalOpen } = useWalletUi();
  const { address, isSupportedNetwork } = useWalletIdentity();
  const token = useOrbytTokenContract();
  const walletCopy = useCopyToClipboard();
  const tokenCopy = useCopyToClipboard();
  const watchAsset = useWatchAsset();
  const [watchMessage, setWatchMessage] = useState<string | null>(null);

  const open = isReceiveModalOpen && Boolean(address);

  function addToWallet() {
    if (!token.address) return;
    setWatchMessage(null);
    watchAsset.mutate(
      {
        type: "ERC20",
        options: { address: token.address, symbol: ORBYT_TOKEN.symbol, decimals: ORBYT_TOKEN.decimals },
      },
      {
        onSuccess: (added) =>
          setWatchMessage(added ? "ORBT was added to your wallet." : "Your wallet didn't add ORBT."),
        onError: () =>
          setWatchMessage("Your wallet couldn't add ORBT automatically. Import it manually with the contract address."),
      }
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setReceiveModalOpen(next);
        if (!next) setWatchMessage(null);
      }}
    >
      <DialogContent className="max-w-[420px]">
        <DialogHeader>
          <DialogTitle>Receive</DialogTitle>
          <DialogDescription>
            AVAX and ORBT both arrive at this same wallet address on {ACTIVE_CHAIN.name}.
          </DialogDescription>
        </DialogHeader>

        {address ? (
          <>
            <div className="mt-5 rounded-[var(--radius-panel)] bg-surface px-5 py-5 text-center">
              <p className="font-display text-xs font-semibold uppercase tracking-wider text-foreground-secondary">
                Your wallet address
              </p>
              <div className="mt-3 flex justify-center">
                <WalletAvatar address={address} size={48} />
              </div>
              <p className="mt-3 break-all font-mono text-sm leading-relaxed text-foreground">{address}</p>
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-warning-muted px-2.5 py-1 font-display text-[11px] font-semibold text-warning">
                <span className="h-1.5 w-1.5 rounded-full bg-warning" aria-hidden="true" />
                {ACTIVE_CHAIN.name} · Chain {ACTIVE_CHAIN.id}
              </span>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button variant="primary" size="md" onClick={() => void walletCopy.copy(address)}>
                  {walletCopy.copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                  {walletCopy.copied ? "Copied" : walletCopy.failed ? "Copy failed" : "Copy address"}
                </Button>
                <Button variant="secondary" size="md" asChild>
                  <a href={getExplorerAddressUrl(address)} target="_blank" rel="noopener noreferrer">
                    Explorer
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </Button>
              </div>
            </div>

            <div className="mt-4 rounded-[var(--radius-card)] border border-border-subtle p-4">
              <div className="flex items-center gap-3">
                <AssetIcon asset="ORBT" size={32} />
                <div className="min-w-0">
                  <p className="font-display text-sm font-semibold text-foreground">ORBT token contract</p>
                  <p className="text-xs text-foreground-secondary">For importing ORBT into your wallet only</p>
                </div>
              </div>

              {token.address && token.isReady ? (
                <>
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-[var(--radius-button)] bg-background px-3 py-2">
                    <a
                      href={getExplorerTokenUrl(token.address)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="truncate font-mono text-xs text-foreground-secondary hover:text-foreground"
                      title={token.address}
                    >
                      {shortenAddress(token.address, 10, 8)}
                    </a>
                    <button
                      type="button"
                      onClick={() => void tokenCopy.copy(token.address as string)}
                      aria-label="Copy token contract address"
                      className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
                    >
                      {tokenCopy.copied ? <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                    </button>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-muted">
                    Import manually: token address above, symbol ORBT, decimals 18.{" "}
                    <span className="text-warning">Never send tokens to the contract address.</span>
                  </p>
                  <Button
                    variant="soft"
                    size="sm"
                    className="mt-3 w-full"
                    onClick={addToWallet}
                    disabled={watchAsset.isPending || !isSupportedNetwork}
                  >
                    <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {isSupportedNetwork ? "Add ORBT to wallet" : "Switch to Fuji to add ORBT"}
                  </Button>
                  {watchMessage ? <p className="mt-2 text-[11px] text-foreground-secondary">{watchMessage}</p> : null}
                </>
              ) : (
                <p className="mt-3 text-xs text-foreground-secondary">
                  {token.status === "loading" ? "Checking the ORBT contract…" : "The ORBT token isn't available yet."}
                </p>
              )}
            </div>

            <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Testnet only — send only Fuji test assets. They have no real monetary value.
            </p>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
