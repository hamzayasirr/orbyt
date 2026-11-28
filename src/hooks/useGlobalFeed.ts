"use client";

import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { usePublicClient, useReadContracts } from "wagmi";
import { BOUNTY_ESCROW } from "@/config/bounties";
import { POST_REGISTRY } from "@/config/posts";
import { useBountyEscrow } from "@/hooks/useBounties";
import { usePostRegistry } from "@/hooks/usePosts";
import { toOnChainBounty } from "@/lib/bounties/chain";
import { nextFeedPage, startSession, type FeedFilter, type FeedKind, type FeedPage, type FeedSession } from "@/lib/feed/pager";
import { toOnChainPost } from "@/lib/posts/chain";

export const FEED_PAGE_SIZE = 12;
export const FEED_QUERY_PREFIX = "global-feed";

type Page = FeedPage & { postTop: bigint | null; bountyTop: bigint | null; unavailable: FeedKind[] };

function idsDown(fromId: bigint, count: number): bigint[] {
  return Array.from({ length: count }, (_, i) => fromId - BigInt(i)).filter((id) => id > BigInt(0));
}

/**
 * Global chronological feed (posts + bounties) read directly from
 * PostRegistry and BountyEscrow: one multicall per chunk, snapshot-based
 * cursors (see lib/feed/pager). Works without a wallet.
 */
export function useGlobalFeed(filter: FeedFilter) {
  const client = usePublicClient({ chainId: POST_REGISTRY.chainId });
  const postRegistry = usePostRegistry();
  const escrow = useBountyEscrow();
  const queryClient = useQueryClient();
  const settling = postRegistry.status === "loading" || escrow.status === "loading";
  const postsOn = postRegistry.isReady && filter !== "bounties";
  const bountiesOn = escrow.isReady && filter !== "posts";

  const queryKey = [FEED_QUERY_PREFIX, POST_REGISTRY.chainId, POST_REGISTRY.address, BOUNTY_ESCROW.address, filter] as const;

  const query = useInfiniteQuery({
    queryKey,
    enabled: Boolean(client) && !settling && (postsOn || bountiesOn),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    initialPageParam: null as FeedSession | null,
    queryFn: async ({ pageParam }): Promise<Page> => {
      const sources = {
        readPosts: async (fromId: bigint, count: number) => {
          const rows = await client!.multicall({
            contracts: idsDown(fromId, count).map((id) => ({ address: POST_REGISTRY.address!, abi: POST_REGISTRY.abi, functionName: "getPost" as const, args: [id] as const })),
            allowFailure: false,
          });
          return rows.map(toOnChainPost);
        },
        readBounties: async (fromId: bigint, count: number) => {
          const rows = await client!.multicall({
            contracts: idsDown(fromId, count).map((id) => ({ address: BOUNTY_ESCROW.address!, abi: BOUNTY_ESCROW.abi, functionName: "getBounty" as const, args: [id] as const })),
            allowFailure: false,
          });
          return rows.map(toOnChainBounty);
        },
      };

      let session = pageParam;
      let postTop: bigint | null = null;
      let bountyTop: bigint | null = null;
      const unavailable: FeedKind[] = [];
      if (!session) {
        // Capture the snapshot (each source independently; one failing doesn't block the other).
        const [postCount, bountyCount] = await Promise.all([
          postsOn
            ? client!.readContract({ address: POST_REGISTRY.address!, abi: POST_REGISTRY.abi, functionName: "getPostCount" }).catch(() => {
                unavailable.push("post");
                return null;
              })
            : Promise.resolve(null),
          bountiesOn
            ? client!.readContract({ address: BOUNTY_ESCROW.address!, abi: BOUNTY_ESCROW.abi, functionName: "getBountyCount" }).catch(() => {
                unavailable.push("bounty");
                return null;
              })
            : Promise.resolve(null),
        ]);
        if (postsOn && bountiesOn && postCount === null && bountyCount === null) throw new Error("feed_unavailable");
        if (!bountiesOn && postsOn && postCount === null) throw new Error("feed_unavailable");
        if (!postsOn && bountiesOn && bountyCount === null) throw new Error("feed_unavailable");
        postTop = postCount;
        bountyTop = bountyCount;
        session = startSession(postCount, bountyCount, filter);
      }
      const page = await nextFeedPage(session, sources, FEED_PAGE_SIZE);
      return { ...page, postTop, bountyTop, unavailable: [...unavailable, ...page.failed] };
    },
    getNextPageParam: (last) => (last.done ? undefined : last.next),
  });

  const pages = query.data?.pages ?? [];
  const items = pages.flatMap((page) => page.items);
  const first = pages[0];
  const unavailableKinds = new Set<FeedKind>(pages.flatMap((page) => page.unavailable));
  if (filter !== "bounties" && !postRegistry.isReady && !settling) unavailableKinds.add("post");
  if (filter !== "posts" && !escrow.isReady && !settling) unavailableKinds.add("bounty");

  // Lightweight "new content" check: two counter reads every 60 s and on focus.
  const counts = useReadContracts({
    contracts: [
      { address: POST_REGISTRY.address ?? undefined, abi: POST_REGISTRY.abi, chainId: POST_REGISTRY.chainId, functionName: "getPostCount" },
      { address: BOUNTY_ESCROW.address ?? undefined, abi: BOUNTY_ESCROW.abi, chainId: BOUNTY_ESCROW.chainId, functionName: "getBountyCount" },
    ],
    allowFailure: true,
    query: { enabled: Boolean(first), refetchInterval: 60_000, refetchOnWindowFocus: true },
  });
  const livePosts = counts.data?.[0]?.status === "success" ? (counts.data[0].result as bigint) : null;
  const liveBounties = counts.data?.[1]?.status === "success" ? (counts.data[1].result as bigint) : null;
  const hasNew = Boolean(
    first &&
      ((filter !== "bounties" && first.postTop !== null && livePosts !== null && livePosts > first.postTop) ||
        (filter !== "posts" && first.bountyTop !== null && liveBounties !== null && liveBounties > first.bountyTop))
  );

  /** Starts a new snapshot session (page 1 again). */
  const refresh = useCallback(() => {
    void queryClient.resetQueries({ queryKey: [FEED_QUERY_PREFIX] });
  }, [queryClient]);

  return {
    items,
    isLoading: settling || query.isLoading,
    isError: query.isError,
    isRefreshing: query.isRefetching && !query.isFetchingNextPage,
    hasMore: Boolean(query.hasNextPage),
    loadMore: () => {
      if (!query.isFetchingNextPage && query.hasNextPage) void query.fetchNextPage();
    },
    isLoadingMore: query.isFetchingNextPage,
    loadMoreError: query.isFetchNextPageError,
    unavailableKinds: [...unavailableKinds],
    nothingConfigured: !settling && !postsOn && !bountiesOn,
    hasNew,
    refresh,
  };
}
