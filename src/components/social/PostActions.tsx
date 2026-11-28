"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ExternalLink, Fingerprint, Link2, MoreHorizontal, Share2 } from "lucide-react";
import { getPostPath, getPostUrl } from "@/config/posts";
import { PostVerification } from "@/components/social/PostVerification";
import { CommentButton, LikeButton } from "@/components/interactions/EngagementButtons";
import { CONTENT_TYPE } from "@/config/interactions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useCopyToClipboard } from "@/hooks/useCopyToClipboard";
import { cn } from "@/lib/utils/cn";
import type { OnChainPost } from "@/types/post";

/** Share via the Web Share API where supported, otherwise copy the link. */
function useSharePost(post: OnChainPost) {
  const copy = useCopyToClipboard();
  const share = async () => {
    const url = getPostUrl(post.id);
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Post on ORBYT", url });
        return;
      } catch (error) {
        if ((error as Error)?.name === "AbortError") return; // user closed the share sheet
      }
    }
    await copy.copy(url);
  };
  return { share, copyLink: () => copy.copy(getPostUrl(post.id)), copied: copy.copied };
}

const actionClass =
  "inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-3 font-display text-[13px] font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Post action bar: like, comments, share, copy link, on-chain record. Counts
 * are real (SocialInteractions); no placeholder buttons or fake numbers.
 */
export function PostActions({ post, className }: { post: OnChainPost; className?: string }) {
  const { share, copyLink, copied } = useSharePost(post);
  const [verifyOpen, setVerifyOpen] = useState(false);

  return (
    <div className={cn("-ml-3 flex items-center gap-1", className)} onClick={(event) => event.stopPropagation()}>
      <LikeButton contentType={CONTENT_TYPE.post} contentId={post.id} />
      <CommentButton contentType={CONTENT_TYPE.post} contentId={post.id} href={getPostPath(post.id)} />
      <button type="button" onClick={() => void share()} className={actionClass}>
        <Share2 className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Share</span>
      </button>
      <button type="button" onClick={() => void copyLink()} className={actionClass}>
        {copied ? <Check className="h-4 w-4 text-success" aria-hidden="true" /> : <Link2 className="h-4 w-4" aria-hidden="true" />}
        <span className="hidden sm:inline">{copied ? "Copied" : "Copy link"}</span>
      </button>
      <button type="button" onClick={() => setVerifyOpen(true)} className={cn(actionClass, "ml-auto")} aria-label="View on-chain record">
        <Fingerprint className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">On-chain</span>
      </button>
      <PostVerification post={post} open={verifyOpen} onOpenChange={setVerifyOpen} />
    </div>
  );
}

/** Overflow menu for the post header. */
export function PostMenu({ post, showOpen = true }: { post: OnChainPost; showOpen?: boolean }) {
  const { copyLink, copied } = useSharePost(post);
  const [verifyOpen, setVerifyOpen] = useState(false);

  return (
    <div onClick={(event) => event.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Post options"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[220px]">
          <DropdownMenuItem onSelect={() => void copyLink()}>
            {copied ? <Check className="h-4 w-4 text-success" aria-hidden="true" /> : <Link2 className="h-4 w-4" aria-hidden="true" />}
            Copy link
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setVerifyOpen(true)}>
            <Fingerprint className="h-4 w-4" aria-hidden="true" />
            View on-chain record
          </DropdownMenuItem>
          {showOpen ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href={getPostPath(post.id)}>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  Open post
                </Link>
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <PostVerification post={post} open={verifyOpen} onOpenChange={setVerifyOpen} />
    </div>
  );
}
