"use client";

import { ExternalLink } from "lucide-react";
import { PostContent } from "@/components/social/PostContent";
import { PostMediaGrid } from "@/components/social/PostMediaGrid";
import { PostContentSkeleton } from "@/components/social/PostSkeleton";
import { useSubmissionMetadata } from "@/hooks/useBounties";
import { linkLabel, toSafeHref } from "@/lib/posts/linkify";
import type { SubmissionMetadata } from "@/types/bounty";

/** Renders validated submission metadata: plain text, safe links, images. */
export function SubmissionBody({ doc, full = false }: { doc: SubmissionMetadata; full?: boolean }) {
  return (
    <div className="space-y-3">
      <PostContent text={doc.text} full={full} />
      {doc.links.length > 0 ? (
        <ul className="space-y-1.5">
          {doc.links.map((link) => {
            const href = toSafeHref(link);
            return href ? (
              <li key={link}>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer nofollow ugc"
                  onClick={(event) => event.stopPropagation()}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-xs text-primary-soft hover:underline"
                >
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{linkLabel(link, 60)}</span>
                </a>
              </li>
            ) : null;
          })}
        </ul>
      ) : null}
      <PostMediaGrid media={doc.media} />
    </div>
  );
}

/** Resolves a submission's IPFS metadata with independent fallbacks. */
export function SubmissionContent({ uri, full }: { uri: string; full?: boolean }) {
  const state = useSubmissionMetadata(uri);
  if (state.status === "loading") return <PostContentSkeleton />;
  if (state.status === "ok") return <SubmissionBody doc={state.value} full={full} />;
  return (
    <p className="rounded-[var(--radius-card)] bg-surface/60 px-3 py-2.5 text-xs text-foreground-secondary">
      {state.status === "unavailable" ? (
        <>
          This submission&apos;s content isn&apos;t reachable right now.{" "}
          <button type="button" onClick={state.retry} className="cursor-pointer font-semibold text-foreground hover:underline">
            Retry
          </button>
        </>
      ) : (
        "This submission's content can't be displayed. Its on-chain record is still valid."
      )}
    </p>
  );
}
