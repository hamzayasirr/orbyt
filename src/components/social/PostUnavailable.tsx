"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { CloudOff, FileWarning, RefreshCw } from "lucide-react";
import type { PostMetadataState } from "@/types/post";

/** Inline notice when a post's IPFS content can't be shown. The on-chain record stays visible. */
export function PostContentUnavailable({ state }: { state: Exclude<PostMetadataState, { status: "ok" } | { status: "loading" }> }) {
  const unreachable = state.status === "unavailable";
  const retry = state.status === "unavailable" || state.status === "malformed" ? state.retry : undefined;
  return (
    <div
      className="flex items-start gap-3 rounded-[var(--radius-card)] border border-border-subtle bg-surface/60 px-3.5 py-3 text-sm text-foreground-secondary"
      onClick={(event) => event.stopPropagation()}
    >
      {unreachable ? <CloudOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <FileWarning className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
      <div className="min-w-0 flex-1">
        <p className="text-foreground">
          {unreachable
            ? "This post's content isn't reachable right now."
            : state.status === "unsupported"
              ? "This post uses a format this version of ORBYT can't display yet."
              : "This post's content can't be displayed."}
        </p>
        <p className="mt-0.5 text-xs">The on-chain record is still valid. You can check it under On-chain.</p>
      </div>
      {retry ? (
        <button
          type="button"
          onClick={retry}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 font-display text-xs font-medium text-foreground hover:bg-surface-hover"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" />
          Retry
        </button>
      ) : null}
    </div>
  );
}

/** Full-panel state for a post page (not found, hidden, invalid id, registry down). */
export function PostUnavailable({ icon: Icon, title, description, action }: { icon: LucideIcon; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-panel)] bg-sidebar px-6 py-12 text-center">
      <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-surface text-foreground-secondary">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <h2 className="font-display text-lg font-semibold text-foreground">{title}</h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-foreground-secondary">{description}</p>
      {action ? <div className="mt-6 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}
