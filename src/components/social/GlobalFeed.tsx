"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, ArrowUp, Loader2, MessageSquareText, RefreshCw, Trophy } from "lucide-react";
import { BountyCard } from "@/components/bounties/BountyCard";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { PostCard } from "@/components/social/PostCard";
import { PostListSkeleton } from "@/components/social/PostSkeleton";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useGlobalFeed } from "@/hooks/useGlobalFeed";
import type { FeedFilter, FeedKind } from "@/lib/feed/pager";
import { cn } from "@/lib/utils/cn";

// Remembers the tab across client-side navigation (first load is always "All").
let lastTab: FeedFilter = "all";

const TABS: Array<{ value: FeedFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "posts", label: "Posts" },
  { value: "bounties", label: "Bounties" },
];

/** Home: chronological global feed of posts and bounties (public, no wallet needed). */
export function GlobalFeed() {
  const [tab, setTab] = useState<FeedFilter>(lastTab);
  return (
    <Tabs
      value={tab}
      onValueChange={(value) => {
        lastTab = value as FeedFilter;
        setTab(value as FeedFilter);
      }}
    >
      <FeedList key={tab} filter={tab} tabs={
        <TabsList variant="pill">
          {TABS.map((item) => (
            <TabsTrigger key={item.value} value={item.value} variant="pill">
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
      } />
    </Tabs>
  );
}

const KIND_LABEL: Record<FeedKind, string> = { post: "Posts", bounty: "Bounties" };

function FeedList({ filter, tabs }: { filter: FeedFilter; tabs: ReactNode }) {
  const feed = useGlobalFeed(filter);
  const ui = useWalletUi();
  const sentinel = useRef<HTMLDivElement>(null);
  const { loadMore, hasMore, isLoadingMore, loadMoreError } = feed;

  // Infinite scroll (Load more button stays as a fallback).
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasMore || loadMoreError) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting) && !isLoadingMore) loadMore();
    }, { rootMargin: "600px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, isLoadingMore, loadMore, loadMoreError]);

  const partial = feed.unavailableKinds.filter((kind) => filter === "all" || (filter === "posts" ? kind === "post" : kind === "bounty"));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        {tabs}
        <button
          type="button"
          onClick={feed.refresh}
          disabled={feed.isLoading || feed.isRefreshing}
          aria-label="Refresh feed"
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground disabled:opacity-50"
        >
          <RefreshCw className={cn("h-4 w-4", feed.isRefreshing && "animate-spin")} aria-hidden="true" />
        </button>
      </div>

      {feed.hasNew ? (
        <div className="sticky top-3 z-20 flex justify-center">
          <button
            type="button"
            onClick={() => {
              feed.refresh();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="orbyt-pop inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 font-display text-xs font-semibold text-primary-foreground shadow-[0_6px_20px_rgba(255,55,199,0.3)]"
            data-state="open"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            New content · Show
          </button>
        </div>
      ) : null}

      {partial.length > 0 && !feed.nothingConfigured && feed.items.length > 0 ? (
        <p className="flex items-center gap-2 rounded-[var(--radius-card)] bg-warning-muted px-3.5 py-2 text-xs text-foreground-secondary">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
          {partial.map((kind) => KIND_LABEL[kind]).join(" and ")} couldn&apos;t be loaded right now. Showing everything else.
        </p>
      ) : null}

      {feed.nothingConfigured ? (
        <EmptyState icon={MessageSquareText} title="The feed isn't live yet" description="Posts and bounties appear here once ORBYT's contracts are connected." />
      ) : feed.isLoading ? (
        <PostListSkeleton count={3} />
      ) : feed.isError ? (
        <EmptyState
          icon={AlertCircle}
          title="Couldn't load the feed"
          description="We couldn't reach Avalanche Fuji. This isn't an empty feed; please try again."
          action={
            <Button variant="secondary" size="md" pill onClick={feed.refresh}>
              Try again
            </Button>
          }
        />
      ) : feed.items.length === 0 ? (
        partial.length > 0 ? (
          <EmptyState
            icon={AlertCircle}
            title={`${partial.map((kind) => KIND_LABEL[kind]).join(" and ")} couldn't be loaded`}
            description="We couldn't reach this part of ORBYT right now. Please try again."
            action={
              <Button variant="secondary" size="md" pill onClick={feed.refresh}>
                Try again
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={filter === "bounties" ? Trophy : MessageSquareText}
            title={filter === "bounties" ? "No bounties yet" : filter === "posts" ? "No posts yet" : "Nothing here yet"}
            description={filter === "bounties" ? "Post a task with an ORBT reward locked in escrow." : "Be the first to share something with the ORBYT community."}
            action={
              <Button variant="primary" size="md" pill onClick={() => (filter === "bounties" ? ui.setBountyComposerOpen(true) : ui.setComposerOpen(true))}>
                {filter === "bounties" ? "Create a bounty" : "Create a post"}
              </Button>
            }
          />
        )
      ) : (
        <>
          <div className="divide-y divide-border-subtle overflow-hidden rounded-[var(--radius-panel)] bg-sidebar">
            {feed.items.map((item) =>
              item.kind === "post" ? <PostCard key={item.key} post={item.post} /> : <BountyCard key={item.key} bounty={item.bounty} />
            )}
          </div>
          <div ref={sentinel} aria-hidden="true" />
          {feed.hasMore ? (
            <div className="flex justify-center">
              <Button variant="secondary" size="md" pill onClick={feed.loadMore} disabled={feed.isLoadingMore}>
                {feed.isLoadingMore ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                {feed.loadMoreError ? "Retry" : "Load more"}
              </Button>
            </div>
          ) : (
            <p className="py-4 text-center text-xs text-muted">You&apos;re all caught up.</p>
          )}
        </>
      )}
    </div>
  );
}
