"use client";

import type { KeyboardEvent, MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Clock, Trophy, Users } from "lucide-react";
import { getBountyPath, toBountyCategory } from "@/config/bounties";
import { BountyPhaseBadge, EscrowIndicator, RewardAmount } from "@/components/bounties/BountyBits";
import { CommentButton, LikeButton } from "@/components/interactions/EngagementButtons";
import { CONTENT_TYPE } from "@/config/interactions";
import { IpfsImage } from "@/components/profile/IpfsImage";
import { PostAuthor } from "@/components/social/PostAuthor";
import { MediaUnavailable } from "@/components/social/PostMediaGrid";
import { PostContentSkeleton } from "@/components/social/PostSkeleton";
import { useBountyMetadata } from "@/hooks/useBounties";
import { useNowSeconds } from "@/hooks/useNow";
import { deriveBountyPhase, formatRemaining } from "@/lib/bounties/chain";
import { cn } from "@/lib/utils/cn";
import type { BountyPhase, OnChainBounty } from "@/types/bounty";

export function deadlineLabel(bounty: OnChainBounty, phase: BountyPhase, now: number): string {
  if (phase === "accepting") return now ? `Closes in ${formatRemaining(bounty.submissionDeadline - now)}` : "Open";
  if (phase === "under_review") return now ? `Review ends in ${formatRemaining(bounty.settlementDeadline - now)}` : "Under review";
  if (phase === "refund_available") return "Review period ended";
  if (phase === "completed") return "Reward paid";
  return "Reward refunded";
}

/**
 * Reusable bounty card (marketplace now; can sit next to PostCard in a future
 * feed). Money, deadlines, counts and status come from BountyEscrow; title,
 * description, category and image from validated IPFS metadata.
 */
export function BountyCard({ bounty, className }: { bounty: OnChainBounty; className?: string }) {
  const router = useRouter();
  const metadata = useBountyMetadata(bounty.metadataURI);
  const now = useNowSeconds();
  const phase = deriveBountyPhase(bounty, now || bounty.createdAt);
  const href = getBountyPath(bounty.id);
  const doc = metadata.status === "ok" ? metadata.value : null;
  const cover = doc?.media[0];

  function open(event: MouseEvent<HTMLElement>) {
    const target = event.target as HTMLElement;
    if (!event.currentTarget.contains(target) || target.closest("a,button,[role='menuitem']")) return;
    if (window.getSelection()?.toString()) return;
    router.push(href);
  }
  function onKey(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Enter" && event.target === event.currentTarget) router.push(href);
  }

  return (
    <article
      onClick={open}
      onKeyDown={onKey}
      tabIndex={0}
      aria-label={doc ? `Bounty: ${doc.title}` : `Bounty #${bounty.id.toString()}`}
      className={cn("cursor-pointer px-4 py-4 transition-colors duration-150 hover:bg-surface/40 focus-visible:bg-surface/40 focus-visible:outline-none sm:px-5", className)}
    >
      <PostAuthor author={bounty.creator} createdAt={bounty.createdAt} postHref={href} />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-primary-muted px-2 py-0.5 font-display text-[11px] font-semibold text-primary-soft">
          <Trophy className="h-3 w-3" aria-hidden="true" />
          Bounty
        </span>
        <span className="rounded-full bg-surface px-2 py-0.5 font-display text-[11px] font-medium text-foreground-secondary">
          {doc ? toBountyCategory(doc.category) : "Bounty"}
        </span>
        <BountyPhaseBadge phase={phase} />
      </div>

      <div className="mt-2.5">
        {metadata.status === "loading" ? (
          <PostContentSkeleton />
        ) : doc ? (
          <>
            <h3 className="break-words font-display text-lg font-semibold leading-snug text-foreground">{doc.title}</h3>
            <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-foreground-secondary">{doc.description}</p>
          </>
        ) : (
          <p className="text-sm text-foreground-secondary">This bounty&apos;s details aren&apos;t available right now. The on-chain reward and deadlines below are still valid.</p>
        )}
      </div>

      {cover ? (
        <div className="mt-3 aspect-[16/9] overflow-hidden rounded-[18px] bg-surface">
          <IpfsImage uri={cover.uri} alt={cover.alt ?? ""} className="h-full w-full" fallback={<MediaUnavailable />} />
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3 rounded-[var(--radius-card)] bg-surface/60 px-3.5 py-3">
        <div className="min-w-0">
          <RewardAmount value={bounty.reward} />
          <div className="mt-0.5">
            <EscrowIndicator phase={phase} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-foreground-secondary">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {deadlineLabel(bounty, phase, now)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            {bounty.submissionCount} {bounty.submissionCount === 1 ? "submission" : "submissions"}
          </span>
          <Link
            href={href}
            className="inline-flex items-center gap-1 rounded-full bg-primary-muted px-2.5 py-1 font-display text-xs font-semibold text-primary-soft hover:bg-primary-muted/80"
          >
            {phase === "accepting" ? "View & submit" : phase === "completed" ? "View winner" : "View bounty"}
            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </div>
      <div className="-ml-3 mt-2 flex items-center gap-1" onClick={(event) => event.stopPropagation()}>
        <LikeButton contentType={CONTENT_TYPE.bounty} contentId={bounty.id} />
        <CommentButton contentType={CONTENT_TYPE.bounty} contentId={bounty.id} href={href} />
      </div>
    </article>
  );
}
