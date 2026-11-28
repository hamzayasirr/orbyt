"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Loader2,
  XCircle,
} from "lucide-react";
import { ACTIVE_CHAIN, getExplorerTxUrl } from "@/config/chains";
import { ORBYT_TOKEN } from "@/config/token";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { AssetIcon } from "@/components/wallet/AssetIcon";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useOrbtBalance, TOKEN_STATUS_MESSAGE } from "@/hooks/useOrbytToken";
import { useTokenTransfer, type TransferPhase } from "@/hooks/useTokenTransfer";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { formatTokenAmount, shortenAddress } from "@/lib/blockchain/format";
import { parseRecipient, parseTokenAmount, toExactDecimalString } from "@/lib/blockchain/token";
import { cn } from "@/lib/utils/cn";

const IN_FLIGHT: TransferPhase[] = ["awaiting_approval", "submitted", "confirming"];
const STATUS_PHASES: TransferPhase[] = [...IN_FLIGHT, "confirmed", "rejected", "failed"];

const inputClass =
  "w-full rounded-[var(--radius-button)] border border-border-subtle bg-background px-3.5 py-3 text-sm text-foreground placeholder:text-muted transition-colors focus:border-primary/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";

/** Send ORBT: validate → simulate & estimate → explicit approval → receipt. */
export function SendTokenModal() {
  const { isSendModalOpen, setSendModalOpen, switchToFuji } = useWalletUi();
  const identity = useWalletIdentity();
  const orbt = useOrbtBalance();
  const transfer = useTokenTransfer();

  const [recipientInput, setRecipientInput] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [step, setStep] = useState<"form" | "review">("form");

  const recipient = parseRecipient(recipientInput);
  const amount = parseTokenAmount(amountInput, orbt.decimals, orbt.value);
  const { reset: resetTransfer } = transfer;

  // Account or network changes invalidate any in-progress form.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStep("form");
    resetTransfer();
  }, [identity.address, identity.chainId, resetTransfer]);

  const inFlight = IN_FLIGHT.includes(transfer.phase);
  const showStatus = STATUS_PHASES.includes(transfer.phase);
  const tokenReady = orbt.tokenStatus === "ready";

  const avaxBalance = identity.balance.value;
  const feeTooHigh = useMemo(
    () =>
      transfer.estimate && avaxBalance !== undefined ? transfer.estimate.maxFee > avaxBalance : false,
    [transfer.estimate, avaxBalance]
  );

  function close(open: boolean) {
    setSendModalOpen(open);
    if (!open && !inFlight) {
      setStep("form");
      setRecipientInput("");
      setAmountInput("");
      transfer.reset();
    }
  }

  async function handleReview() {
    if (!recipient.ok || !amount.ok) return;
    const ok = await transfer.prepare(recipient.address, amount.value);
    if (ok) setStep("review");
  }

  function handleConfirm() {
    if (!recipient.ok || !amount.ok || feeTooHigh) return;
    void transfer.send(recipient.address, amount.value);
  }

  const blockingReason = !identity.isConnected
    ? "Connect your wallet to send ORBT."
    : !identity.isSupportedNetwork
      ? "Switch to Avalanche Fuji to send ORBT."
      : !tokenReady && orbt.tokenStatus !== "loading"
        ? TOKEN_STATUS_MESSAGE[orbt.tokenStatus as keyof typeof TOKEN_STATUS_MESSAGE]
        : null;

  return (
    <Dialog open={isSendModalOpen} onOpenChange={close}>
      <DialogContent className="max-w-[440px]">
        {showStatus ? (
          <TransferStatusView
            phase={transfer.phase}
            hash={transfer.hash}
            error={transfer.error}
            amountLabel={amount.ok ? formatTokenAmount(amount.value, orbt.decimals, 6) : ""}
            recipient={recipient.ok ? recipient.address : undefined}
            onDone={() => close(false)}
            onRetry={() => {
              transfer.reset();
              setStep("form");
            }}
          />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{step === "review" ? "Review transfer" : "Send ORBT"}</DialogTitle>
              <DialogDescription>
                {step === "review"
                  ? "Check the details. Your wallet will ask you to approve."
                  : `Send ORBT to any wallet on ${ACTIVE_CHAIN.name}.`}
              </DialogDescription>
            </DialogHeader>

            {step === "form" ? (
              <div className="mt-5 space-y-4">
                <div className="flex items-center justify-between rounded-[var(--radius-card)] bg-surface px-4 py-3">
                  <div className="flex items-center gap-3">
                    <AssetIcon asset="ORBT" size={36} />
                    <div>
                      <p className="font-display text-sm font-semibold text-foreground">ORBYT</p>
                      <p className="text-xs text-foreground-secondary">ORBT · Testnet</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-foreground-secondary">Available</p>
                    <p className="font-display text-sm font-semibold tabular-nums text-foreground">
                      {orbt.formatted !== undefined ? `${orbt.formatted} ORBT` : orbt.isLoading ? "…" : "—"}
                    </p>
                  </div>
                </div>

                <label className="block space-y-1.5">
                  <span className="font-display text-xs font-medium text-foreground-secondary">Recipient</span>
                  <input
                    value={recipientInput}
                    onChange={(e) => setRecipientInput(e.target.value)}
                    placeholder="0x… wallet address"
                    spellCheck={false}
                    autoComplete="off"
                    className={cn(inputClass, "font-mono")}
                    aria-invalid={Boolean(recipient.ok === false && recipient.error)}
                  />
                  {!recipient.ok && recipient.error ? (
                    <span className="block text-xs text-destructive">{recipient.error}</span>
                  ) : null}
                </label>

                <label className="block space-y-1.5">
                  <span className="font-display text-xs font-medium text-foreground-secondary">Amount</span>
                  <div className="relative">
                    <input
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value.replace(",", "."))}
                      placeholder="0.0"
                      inputMode="decimal"
                      autoComplete="off"
                      className={cn(inputClass, "pr-24 font-display text-lg tabular-nums")}
                      aria-invalid={Boolean(amount.ok === false && amount.error)}
                    />
                    <button
                      type="button"
                      disabled={orbt.value === undefined || orbt.isZero}
                      onClick={() => orbt.value !== undefined && setAmountInput(toExactDecimalString(orbt.value, orbt.decimals))}
                      className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-full bg-primary-muted px-3 py-1 font-display text-xs font-semibold text-primary-soft transition-colors hover:bg-primary-muted/70 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Max
                    </button>
                  </div>
                  {!amount.ok && amount.error ? (
                    <span className="block text-xs text-destructive">{amount.error}</span>
                  ) : null}
                </label>

                <NetworkRow ok={identity.isSupportedNetwork} />

                {blockingReason ? (
                  <p role="alert" className="flex items-start gap-2 rounded-[var(--radius-button)] bg-warning-muted px-3 py-2.5 text-xs text-warning">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {blockingReason}
                  </p>
                ) : null}
                {transfer.error ? (
                  <p role="alert" className="flex items-start gap-2 rounded-[var(--radius-button)] bg-destructive-muted px-3 py-2.5 text-xs text-destructive">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {transfer.error}
                  </p>
                ) : null}

                {identity.isConnected && !identity.isSupportedNetwork ? (
                  <Button variant="primary" size="lg" className="w-full" onClick={switchToFuji}>
                    Switch to Fuji
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="lg"
                    className="w-full"
                    disabled={Boolean(blockingReason) || !recipient.ok || !amount.ok || transfer.phase === "preparing"}
                    onClick={() => void handleReview()}
                  >
                    {transfer.phase === "preparing" ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        Checking transfer…
                      </>
                    ) : (
                      "Review transfer"
                    )}
                  </Button>
                )}
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="rounded-[var(--radius-card)] bg-surface p-4">
                  <p className="text-xs text-foreground-secondary">You send</p>
                  <div className="mt-1 flex items-center gap-2.5">
                    <AssetIcon asset="ORBT" size={28} />
                    <span className="font-display text-2xl font-semibold tabular-nums text-foreground">
                      {amount.ok ? formatTokenAmount(amount.value, orbt.decimals, 6) : "—"} ORBT
                    </span>
                  </div>
                </div>
                <dl className="space-y-2.5 rounded-[var(--radius-card)] border border-border-subtle p-4 text-sm">
                  <Row label="To">
                    <span className="font-mono text-foreground" title={recipient.ok ? recipient.address : undefined}>
                      {recipient.ok ? shortenAddress(recipient.address) : "—"}
                    </span>
                  </Row>
                  <Row label="Network">
                    <span className="text-foreground">{ACTIVE_CHAIN.name}</span>
                  </Row>
                  <Row label="Network fee (max)">
                    <span className="tabular-nums text-foreground">
                      {transfer.estimate
                        ? `≤ ${formatTokenAmount(transfer.estimate.maxFee, 18, 6)} AVAX`
                        : "Unavailable"}
                    </span>
                  </Row>
                </dl>
                {feeTooHigh ? (
                  <p role="alert" className="flex items-start gap-2 rounded-[var(--radius-button)] bg-destructive-muted px-3 py-2.5 text-xs text-destructive">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Not enough test AVAX to cover the network fee. Get some from the Fuji faucet.
                  </p>
                ) : null}
                <div className="grid grid-cols-[auto_1fr] gap-2">
                  <Button variant="secondary" size="lg" onClick={() => setStep("form")}>
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back
                  </Button>
                  <Button
                    variant="primary"
                    size="lg"
                    disabled={feeTooHigh || !identity.isSupportedNetwork}
                    onClick={handleConfirm}
                  >
                    Confirm transfer
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-foreground-secondary">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function NetworkRow({ ok }: { ok: boolean }) {
  return (
    <div className="flex items-center justify-between text-xs">
      <span className="text-foreground-secondary">Network</span>
      <span className={cn("inline-flex items-center gap-1.5 font-display font-medium", ok ? "text-foreground" : "text-warning")}>
        <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", ok ? "bg-success" : "bg-warning")} />
        {ok ? ACTIVE_CHAIN.name : "Wrong network"}
      </span>
    </div>
  );
}

interface TransferStatusViewProps {
  phase: TransferPhase;
  hash?: `0x${string}`;
  error: string | null;
  amountLabel: string;
  recipient?: `0x${string}`;
  onDone: () => void;
  onRetry: () => void;
}

const STATUS_COPY: Partial<Record<TransferPhase, { title: string; body: string }>> = {
  awaiting_approval: { title: "Approve in your wallet", body: "Confirm the transfer in your wallet to continue." },
  submitted: { title: "Transaction submitted", body: "Waiting for Avalanche Fuji to include it…" },
  confirming: { title: "Confirming", body: "Waiting for the transaction receipt…" },
  confirmed: { title: "Transfer confirmed", body: "The transaction succeeded on-chain." },
  rejected: { title: "Transfer cancelled", body: "" },
  failed: { title: "Transfer failed", body: "" },
};

function TransferStatusView({ phase, hash, error, amountLabel, recipient, onDone, onRetry }: TransferStatusViewProps) {
  const copy = STATUS_COPY[phase];
  const pending = IN_FLIGHT.includes(phase);

  return (
    <div className="flex flex-col items-center px-2 pb-1 pt-4 text-center" aria-live="polite">
      {pending ? (
        <Loader2 className="h-12 w-12 animate-spin text-primary" aria-hidden="true" />
      ) : phase === "confirmed" ? (
        <CheckCircle2 className="h-12 w-12 text-success" aria-hidden="true" />
      ) : (
        <XCircle className="h-12 w-12 text-destructive" aria-hidden="true" />
      )}
      <DialogTitle className="mt-4">{copy?.title}</DialogTitle>
      <DialogDescription className="mt-1.5">{error ?? copy?.body}</DialogDescription>
      {amountLabel && recipient ? (
        <p className="mt-3 font-display text-sm text-foreground">
          {amountLabel} ORBT → <span className="font-mono">{shortenAddress(recipient)}</span>
        </p>
      ) : null}
      {hash ? (
        <a
          href={getExplorerTxUrl(hash)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex max-w-full items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 font-mono text-xs text-foreground-secondary transition-colors hover:text-foreground"
        >
          <span className="truncate">{shortenAddress(hash, 10, 8)}</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </a>
      ) : null}
      {!pending ? (
        <div className="mt-6 grid w-full grid-cols-2 gap-2">
          <Button variant="secondary" size="lg" onClick={onDone}>
            Close
          </Button>
          <Button variant="primary" size="lg" onClick={onRetry}>
            {phase === "confirmed" ? "Send more" : "Try again"}
          </Button>
        </div>
      ) : null}
      {ORBYT_TOKEN.testnetNotice ? (
        <p className="mt-4 text-[11px] text-muted">{ORBYT_TOKEN.testnetNotice}</p>
      ) : null}
    </div>
  );
}
