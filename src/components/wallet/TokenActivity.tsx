"use client";

import { AlertCircle, ArrowDownLeft, ArrowUpRight, ExternalLink, Loader2, Repeat, ReceiptText } from "lucide-react";
import { getExplorerTxUrl } from "@/config/chains";
import { ORBYT_TOKEN } from "@/config/token";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useTokenActivity, type TokenActivityItem } from "@/hooks/useTokenActivity";
import { formatTokenAmount, shortenAddress } from "@/lib/blockchain/format";
import { cn } from "@/lib/utils/cn";

const DIRECTION = {
  in: { label: "Received", icon: ArrowDownLeft, sign: "+", tone: "text-success" },
  out: { label: "Sent", icon: ArrowUpRight, sign: "−", tone: "text-foreground" },
  self: { label: "Self transfer", icon: Repeat, sign: "", tone: "text-foreground-secondary" },
} as const;

function formatTime(timestamp?: number): string | null {
  if (!timestamp) return null;
  return new Date(timestamp * 1000).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Recent ORBT transfers for the connected wallet, read from on-chain
 * Transfer events (bounded ranges). Labelled as plain transfers only.
 */
export function TokenActivity({ enabled }: { enabled: boolean }) {
  const activity = useTokenActivity(enabled);
  const pages = activity.data?.pages ?? [];
  const items = pages.flatMap((page) => page.items);
  const scanned =
    pages.length > 0
      ? `Scanned blocks ${pages[pages.length - 1].fromBlock.toString()}–${pages[0].toBlock.toString()}`
      : null;

  return (
    <section className="rounded-[var(--radius-panel)] bg-sidebar p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold text-foreground">Recent ORBT activity</h2>
          <p className="text-xs text-muted">
            Read from the token contract · recent blocks only{scanned ? ` · ${scanned}` : ""}
          </p>
        </div>
      </div>

      {!enabled ? (
        <p className="mt-4 text-sm text-foreground-secondary">Activity appears once the ORBT token is available.</p>
      ) : activity.isLoading ? (
        <div className="mt-4 space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : activity.isError ? (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-[var(--radius-card)] bg-destructive-muted px-4 py-3 text-sm text-destructive">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            Couldn&apos;t load activity from Avalanche Fuji.
          </span>
          <Button variant="ghost" size="sm" onClick={() => void activity.refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          {items.length === 0 ? (
            <div className="mt-4 flex flex-col items-center rounded-[var(--radius-card)] bg-surface px-4 py-8 text-center">
              <ReceiptText className="h-6 w-6 text-muted" aria-hidden="true" />
              <p className="mt-2 font-display text-sm font-semibold text-foreground">No ORBT transfers found</p>
              <p className="mt-1 text-xs text-foreground-secondary">
                {activity.hasNextPage ? "Nothing in the recent blocks scanned so far." : "This wallet has no ORBT transfers yet."}
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-border-subtle">
              {items.map((item) => (
                <ActivityRow key={item.id} item={item} />
              ))}
            </ul>
          )}

          {activity.hasNextPage ? (
            <Button
              variant="ghost"
              size="sm"
              className="mt-3 w-full"
              disabled={activity.isFetchingNextPage}
              onClick={() => void activity.fetchNextPage()}
            >
              {activity.isFetchingNextPage ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
              Load earlier blocks
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}

function ActivityRow({ item }: { item: TokenActivityItem }) {
  const meta = DIRECTION[item.direction];
  const Icon = meta.icon;
  const time = formatTime(item.timestamp);

  return (
    <li className="flex items-center gap-3 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-foreground-secondary">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-display text-sm font-semibold text-foreground">{meta.label}</p>
        <p className="truncate text-xs text-foreground-secondary">
          {item.direction === "in" ? "From " : item.direction === "out" ? "To " : ""}
          <span className="font-mono">{shortenAddress(item.counterparty)}</span>
          {time ? ` · ${time}` : ` · block ${item.blockNumber.toString()}`}
        </p>
      </div>
      <div className="text-right">
        <p className={cn("font-display text-sm font-semibold tabular-nums", meta.tone)}>
          {meta.sign}
          {formatTokenAmount(item.amount, ORBYT_TOKEN.decimals, 4)} ORBT
        </p>
        <a
          href={getExplorerTxUrl(item.hash)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-mono text-[11px] text-muted hover:text-foreground"
        >
          {shortenAddress(item.hash, 6, 4)}
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </div>
    </li>
  );
}
