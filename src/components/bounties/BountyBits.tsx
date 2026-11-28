"use client";

import { Check, CheckCircle2, Clock, ExternalLink, Hourglass, Loader2, Lock, RotateCcw, XCircle } from "lucide-react";
import { getExplorerTxUrl } from "@/config/chains";
import { ORBYT_TOKEN } from "@/config/token";
import { PHASE_LABEL } from "@/lib/bounties/chain";
import type { BountyErrorCode, BountyStage, StageInfo } from "@/lib/bounties/workflows";
import { formatTokenAmount, shortenAddress } from "@/lib/blockchain/format";
import { cn } from "@/lib/utils/cn";
import type { BountyPhase } from "@/types/bounty";

const PHASE_STYLE: Record<BountyPhase, string> = {
  accepting: "bg-primary-muted text-primary-soft",
  under_review: "bg-warning-muted text-warning",
  refund_available: "bg-surface text-foreground-secondary",
  completed: "bg-success-muted text-success",
  refunded: "bg-surface text-foreground-secondary",
};

export function BountyPhaseBadge({ phase, className }: { phase: BountyPhase; className?: string }) {
  const Icon = phase === "completed" ? CheckCircle2 : phase === "under_review" ? Hourglass : phase === "accepting" ? Clock : RotateCcw;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-display text-[11px] font-semibold", PHASE_STYLE[phase], className)}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {PHASE_LABEL[phase]}
    </span>
  );
}

/** Reward amount, exact (string math), in the pink accent. */
export function RewardAmount({ value, size = "md", className }: { value: bigint; size?: "md" | "lg"; className?: string }) {
  return (
    <span className={cn("inline-flex items-baseline gap-1 font-display font-bold tabular-nums text-primary-soft", size === "lg" ? "text-3xl" : "text-lg", className)}>
      {formatTokenAmount(value, ORBYT_TOKEN.decimals, 4)}
      <span className={cn("font-semibold text-primary-soft/80", size === "lg" ? "text-base" : "text-xs")}>{ORBYT_TOKEN.symbol}</span>
    </span>
  );
}

/** Escrow state straight from the contract status (never implied). */
export function EscrowIndicator({ phase }: { phase: BountyPhase }) {
  if (phase === "completed") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
        <Check className="h-3 w-3" aria-hidden="true" />
        Paid to winner
      </span>
    );
  }
  if (phase === "refunded") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-foreground-secondary">
        <RotateCcw className="h-3 w-3" aria-hidden="true" />
        Refunded to creator
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
      <Lock className="h-3 w-3" aria-hidden="true" />
      Funded in escrow
    </span>
  );
}

export type ProgressStep = { key: string; label: string; stages: BountyStage[] };

const STAGE_TEXT: Partial<Record<BountyStage, string>> = {
  preparing: "Checking everything…",
  authenticating: "Sign the message in your wallet to verify it's you. It's free and sends no transaction.",
  publishing_content: "Publishing to IPFS…",
  verifying_content: "Making sure it's reachable on IPFS…",
  approving: "Approve exactly this reward amount of ORBT for the escrow contract in your wallet.",
  approval_confirming: "Waiting for the ORBT approval to confirm…",
  preparing_tx: "Preparing the transaction…",
  awaiting_approval: "Confirm the transaction in your wallet.",
  submitted: "Transaction sent. Waiting for the network…",
  confirming: "Waiting for confirmation on Avalanche…",
  done: "Confirmed on Avalanche.",
};

/** Honest step list: real upload progress, real tx hashes, actionable errors. */
export function BountyProgress({
  steps,
  stage,
  info,
  error,
}: {
  steps: ProgressStep[];
  stage: BountyStage;
  info: StageInfo;
  error: { code: BountyErrorCode; message: string } | null;
}) {
  const activeIndex = Math.max(0, steps.findIndex((step) => step.stages.includes(stage)));
  const uploading = stage === "uploading_images" && info.total;
  const text = error ? error.message : uploading ? `Uploading image ${(info.index ?? 0) + 1} of ${info.total}…` : (STAGE_TEXT[stage] ?? "Working…");

  return (
    <div aria-live="polite">
      <ol className="space-y-3">
        {steps.map((step, index) => {
          const done = index < activeIndex || stage === "done";
          const active = index === activeIndex && stage !== "done";
          const failed = active && Boolean(error);
          return (
            <li key={step.key} className="flex items-center gap-3">
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                  done && "bg-success-muted text-success",
                  active && !failed && "bg-primary-muted text-primary-soft",
                  failed && "bg-destructive-muted text-destructive",
                  !done && !active && "bg-surface text-muted"
                )}
              >
                {done ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : failed ? (
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                ) : active ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                )}
              </span>
              <span className={cn("font-display text-sm", active || done ? "font-semibold text-foreground" : "text-foreground-secondary")}>{step.label}</span>
            </li>
          );
        })}
      </ol>
      <p className={cn("mt-5 text-sm leading-relaxed", error ? "text-destructive" : "text-foreground-secondary")}>{text}</p>
      {uploading && info.progress !== undefined && !error ? (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface">
          <div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${Math.round(info.progress * 100)}%` }} />
        </div>
      ) : null}
      {info.hash ? <TxPill hash={info.hash} /> : null}
    </div>
  );
}

export function TxPill({ hash, label }: { hash: `0x${string}`; label?: string }) {
  return (
    <a
      href={getExplorerTxUrl(hash)}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-4 inline-flex max-w-full items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 font-mono text-xs text-foreground-secondary transition-colors hover:text-foreground"
    >
      {label ? <span className="font-display font-medium">{label}</span> : null}
      <span className="truncate">{shortenAddress(hash, 10, 8)}</span>
      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    </a>
  );
}

export const CONTENT_STEPS: ProgressStep[] = [
  { key: "prepare", label: "Preparing", stages: ["preparing", "authenticating"] },
  { key: "upload", label: "Uploading to IPFS", stages: ["uploading_images", "publishing_content", "verifying_content"] },
];

export const CREATE_STEPS: ProgressStep[] = [
  ...CONTENT_STEPS,
  { key: "approve", label: "Approve ORBT (only if needed)", stages: ["approving", "approval_confirming"] },
  { key: "wallet", label: "Create bounty and lock reward", stages: ["preparing_tx", "awaiting_approval"] },
  { key: "confirm", label: "Confirming on Avalanche", stages: ["submitted", "confirming"] },
];

export const SUBMIT_STEPS: ProgressStep[] = [
  ...CONTENT_STEPS,
  { key: "wallet", label: "Confirm in your wallet", stages: ["preparing_tx", "awaiting_approval"] },
  { key: "confirm", label: "Confirming on Avalanche", stages: ["submitted", "confirming"] },
];

export const SETTLE_STEPS: ProgressStep[] = [
  { key: "wallet", label: "Confirm in your wallet", stages: ["preparing", "preparing_tx", "awaiting_approval"] },
  { key: "confirm", label: "Confirming on Avalanche", stages: ["submitted", "confirming"] },
];
