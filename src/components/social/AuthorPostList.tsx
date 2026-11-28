"use client";

import { AlertCircle, Loader2, PenSquare, Sparkles } from "lucide-react";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { PostCard } from "@/components/social/PostCard";
import { PostListSkeleton } from "@/components/social/PostSkeleton";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { POST_REGISTRY_STATUS_MESSAGE, useAuthorPosts } from "@/hooks/usePosts";

/**
 * An author's published posts read from PostRegistry (newest first, paged).
 * Works without a wallet. Each card resolves its own content, so one broken
 * post never breaks the list.
 */
export function AuthorPostList({
  author,
  isOwn,
  username,
  limit,
  emptyTitle,
}: {
  author: `0x${string}`;
  isOwn: boolean;
  username?: string;
  /** Show at most this many posts and no "Load more" (e.g. home preview). */
  limit?: number;
  emptyTitle?: string;
}) {
  const { setComposerOpen } = useWalletUi();
  const list = useAuthorPosts(author, limit ?? undefined);

  if (list.registryStatus !== "ready" && list.registryStatus !== "loading") {
    return (
      <EmptyState
        icon={Sparkles}
        title="Posts aren't available yet"
        description={POST_REGISTRY_STATUS_MESSAGE[list.registryStatus]}
      />
    );
  }
  if (list.isLoading) return <PostListSkeleton count={limit ? Math.min(limit, 2) : 3} />;
  if (list.isError) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load posts"
        description="We couldn't reach Avalanche Fuji. Please try again."
        action={
          <Button variant="secondary" size="md" pill onClick={list.refetch}>
            Try again
          </Button>
        }
      />
    );
  }
  if (list.posts.length === 0 && !list.hasMore) {
    return (
      <EmptyState
        icon={PenSquare}
        title={emptyTitle ?? "No posts yet"}
        description={isOwn ? "Share your first post. It's published to IPFS and registered on Avalanche." : `When @${username ?? "this user"} publishes, their posts will appear here.`}
        action={
          isOwn ? (
            <Button variant="primary" size="md" pill onClick={() => setComposerOpen(true)}>
              <PenSquare className="h-4 w-4" aria-hidden="true" />
              Create a post
            </Button>
          ) : undefined
        }
      />
    );
  }

  const posts = limit ? list.posts.slice(0, limit) : list.posts;
  return (
    <div className="space-y-3">
      {posts.length > 0 ? (
        <div className="divide-y divide-border-subtle overflow-hidden rounded-[var(--radius-panel)] bg-sidebar">
          {posts.map((post) => (
            <PostCard key={post.id.toString()} post={post} />
          ))}
        </div>
      ) : null}
      {!limit && list.hasMore ? (
        <div className="flex justify-center">
          <Button variant="secondary" size="md" pill onClick={list.loadMore} disabled={list.isLoadingMore}>
            {list.isLoadingMore ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Load more
          </Button>
        </div>
      ) : null}
    </div>
  );
}
