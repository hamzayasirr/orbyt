"use client";

import type { KeyboardEvent, MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { getPostPath } from "@/config/posts";
import { PostActions, PostMenu } from "@/components/social/PostActions";
import { PostAuthor } from "@/components/social/PostAuthor";
import { PostContent } from "@/components/social/PostContent";
import { PostMediaGrid } from "@/components/social/PostMediaGrid";
import { PostContentSkeleton } from "@/components/social/PostSkeleton";
import { PostContentUnavailable } from "@/components/social/PostUnavailable";
import { usePostMetadata } from "@/hooks/usePosts";
import { cn } from "@/lib/utils/cn";
import type { OnChainPost } from "@/types/post";

/**
 * Reusable post presentation (profiles now, the global feed in Phase 6).
 * Data: the on-chain record is passed in; content is resolved from IPFS by
 * CID and validated. A content failure never hides the on-chain record.
 */
export function PostCard({ post, variant = "feed", className }: { post: OnChainPost; variant?: "feed" | "detail"; className?: string }) {
  const router = useRouter();
  const metadata = usePostMetadata(post.metadataURI);
  const href = getPostPath(post.id);
  const detail = variant === "detail";

  // Whole-card navigation in lists, without hijacking links, buttons or text selection.
  function openPost(event: MouseEvent<HTMLElement>) {
    if (detail) return;
    const target = event.target as HTMLElement;
    // React events bubble out of portals (dialogs, menus); ignore those.
    if (!event.currentTarget.contains(target)) return;
    if (target.closest("a,button,[role='menuitem'],[role='dialog']")) return;
    if (window.getSelection()?.toString()) return;
    router.push(href);
  }
  function onKey(event: KeyboardEvent<HTMLElement>) {
    if (!detail && event.key === "Enter" && event.target === event.currentTarget) router.push(href);
  }

  return (
    <article
      onClick={openPost}
      onKeyDown={onKey}
      tabIndex={detail ? undefined : 0}
      aria-label={detail ? undefined : `Post #${post.id.toString()}`}
      className={cn(
        "px-4 py-4 sm:px-5",
        !detail && "cursor-pointer transition-colors duration-150 hover:bg-surface/40 focus-visible:bg-surface/40 focus-visible:outline-none",
        className
      )}
    >
      <PostAuthor author={post.author} createdAt={post.createdAt} postHref={href} size={detail ? "lg" : "md"} menu={<PostMenu post={post} showOpen={!detail} />} />

      <div className="mt-3 space-y-3">
        {metadata.status === "loading" ? (
          <PostContentSkeleton />
        ) : metadata.status === "ok" ? (
          <>
            <PostContent text={metadata.metadata.text} full={detail} />
            <PostMediaGrid media={metadata.metadata.media} />
          </>
        ) : (
          <PostContentUnavailable state={metadata} />
        )}
      </div>

      <PostActions post={post} className="mt-2" />
    </article>
  );
}
