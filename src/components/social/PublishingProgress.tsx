"use client";

import { Check, ExternalLink, Loader2, XCircle } from "lucide-react";
import { ACTIVE_CHAIN, getExplorerTxUrl } from "@/config/chains";
import type { PublishErrorCode, PublishStage, StageDetail } from "@/lib/posts/publishWorkflow";
import { shortenAddress } from "@/lib/blockchain/format";
import { cn } from "@/lib/utils/cn";

type Step = { key: string; label: string; stages: PublishStage[] };

function steps(hasImages: boolean): Step[] {
  return [
    { key: "prepare", label: "Preparing post", stages: ["preparing", "authenticating"] },
    ...(hasImages ? [{ key: "images", label: "Uploading images", stages: ["uploading_images"] as PublishStage[] }] : []),
    { key: "content", label: "Publishing content", stages: ["publishing_content", "verifying_content"] },
    { key: "wallet", label: "Approve in your wallet", stages: ["preparing_tx", "awaiting_approval"] },
    { key: "confirm", label: "Confirming publication", stages: ["submitted", "confirming"] },
  ];
}

const STAGE_TEXT: Partial<Record<PublishStage, string>> = {
  preparing: "Checking your post…",
  authenticating: "Sign the message in your wallet to verify it's you. It's free and doesn't send a transaction.",
  publishing_content: "Publishing your post to IPFS…",
  verifying_content: "Making sure your post is reachable on IPFS…",
  preparing_tx: "Preparing the transaction…",
  awaiting_approval: `Approve the transaction in your wallet. Publishing registers your post on ${ACTIVE_CHAIN.shortName} and uses a small amount of test AVAX.`,
  submitted: "Transaction sent. Waiting for the network…",
  confirming: "Waiting for confirmation on Avalanche…",
};

/** Publishing status: honest stage list, real upload progress, real tx hash. */
export function PublishingProgress({
  stage,
  detail,
  error,
  hasImages,
}: {
  stage: PublishStage;
  detail: StageDetail;
  error: { code: PublishErrorCode; message: string } | null;
  hasImages: boolean;
}) {
  const list = steps(hasImages);
  const activeIndex = Math.max(0, list.findIndex((step) => step.stages.includes(stage)));
  const uploading = stage === "uploading_images" && detail.total;
  const text = error
    ? error.message
    : uploading
      ? `Uploading image ${(detail.index ?? 0) + 1} of ${detail.total}…`
      : (STAGE_TEXT[stage] ?? "Working…");

  return (
    <div aria-live="polite">
      <ol className="space-y-3">
        {list.map((step, index) => {
          const done = index < activeIndex;
          const active = index === activeIndex;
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

      {uploading && detail.progress !== undefined && !error ? (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(detail.progress * 100)}>
          <div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${Math.round(detail.progress * 100)}%` }} />
        </div>
      ) : null}

      {detail.hash ? (
        <a
          href={getExplorerTxUrl(detail.hash)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex max-w-full items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 font-mono text-xs text-foreground-secondary transition-colors hover:text-foreground"
        >
          <span className="truncate">{shortenAddress(detail.hash, 10, 8)}</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </a>
      ) : null}
    </div>
  );
}
