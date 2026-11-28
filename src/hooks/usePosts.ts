"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useBytecode, usePublicClient, useReadContract, useReadContracts } from "wagmi";
import { POST_LIMITS, POST_REGISTRY } from "@/config/posts";
import { findPostCreationTx, toOnChainPost } from "@/lib/posts/chain";
import { recallPostTx } from "@/lib/posts/drafts";
import { parsePostMetadata } from "@/lib/posts/postMetadata";
import { fetchIpfsJson, IpfsFetchError } from "@/lib/storage/gateway";
import { parseIpfsUri } from "@/lib/storage/ipfs";
import { createLimiter } from "@/lib/utils/limit";
import type { OnChainPost, PostMetadata, PostMetadataState } from "@/types/post";

const postContract = {
  address: POST_REGISTRY.address ?? undefined,
  abi: POST_REGISTRY.abi,
  chainId: POST_REGISTRY.chainId,
} as const;

export type PostRegistryStatus = "unconfigured" | "loading" | "rpc_error" | "no_contract" | "mismatch" | "ready";

export const POST_REGISTRY_STATUS_MESSAGE: Record<Exclude<PostRegistryStatus, "ready" | "loading">, string> = {
  unconfigured: "Posting isn't available yet. Check back soon.",
  no_contract: "Posts are temporarily unavailable (registry not found on Avalanche Fuji).",
  mismatch: "Posts are temporarily unavailable (unexpected post registry).",
  rpc_error: "Couldn't reach Avalanche Fuji to load posts. Try again shortly.",
};

/**
 * Validates the configured PostRegistry on Fuji: bytecode exists, constants
 * match, and it is linked to the configured SocialRegistry.
 */
export function usePostRegistry() {
  const configured = Boolean(POST_REGISTRY.address);
  const bytecode = useBytecode({
    address: POST_REGISTRY.address ?? undefined,
    chainId: POST_REGISTRY.chainId,
    query: { enabled: configured, staleTime: 5 * 60_000 },
  });
  const hasCode = Boolean(bytecode.data && bytecode.data !== "0x");
  const probe = useReadContracts({
    contracts: [
      { ...postContract, functionName: "socialRegistry" },
      { ...postContract, functionName: "FIRST_POST_ID" },
      { ...postContract, functionName: "MAX_PAGE_SIZE" },
      { ...postContract, functionName: "isValidMetadataURI", args: [""] },
    ],
    allowFailure: false,
    query: { enabled: configured && hasCode, staleTime: 5 * 60_000 },
  });

  let status: PostRegistryStatus;
  if (!configured) status = "unconfigured";
  else if (bytecode.isError) status = "rpc_error";
  else if (bytecode.isLoading) status = "loading";
  else if (!hasCode) status = "no_contract";
  else if (probe.isError) status = "mismatch";
  else if (probe.isLoading || !probe.data) status = "loading";
  else {
    const [linked, firstId, maxPage, emptyValid] = probe.data;
    const expected = POST_REGISTRY.expectedSocialRegistry;
    status =
      expected &&
      linked.toLowerCase() === expected.toLowerCase() &&
      firstId === POST_REGISTRY.firstPostId &&
      maxPage === POST_REGISTRY.maxPageSize &&
      emptyValid === false
        ? "ready"
        : "mismatch";
  }
  return { status, isReady: status === "ready" };
}

type PostRecordState =
  | { status: "unavailable"; reason: Exclude<PostRegistryStatus, "ready" | "loading"> }
  | { status: "loading" }
  | { status: "error"; retry: () => void }
  | { status: "not_found" }
  | { status: "ok"; post: OnChainPost };

/** One post record from PostRegistry (no wallet needed). */
export function usePostRecord(postId: bigint | null): PostRecordState {
  const registry = usePostRegistry();
  const query = useReadContracts({
    contracts: postId
      ? [
          { ...postContract, functionName: "postExists", args: [postId] },
          { ...postContract, functionName: "getPost", args: [postId] },
        ]
      : [],
    allowFailure: true,
    query: { enabled: registry.isReady && postId !== null },
  });

  if (registry.status === "loading") return { status: "loading" };
  if (registry.status !== "ready") return { status: "unavailable", reason: registry.status };
  if (query.isLoading || !query.data) return query.isError ? { status: "error", retry: () => void query.refetch() } : { status: "loading" };
  const [exists, record] = query.data;
  if (!exists || !record || exists.status !== "success") return { status: "error", retry: () => void query.refetch() };
  if (exists.result === false) return { status: "not_found" };
  if (record.status !== "success" || !record.result) return { status: "error", retry: () => void query.refetch() };
  return { status: "ok", post: toOnChainPost(record.result) };
}

// At most 4 post metadata documents are fetched from gateways at once.
const metadataLimiter = createLimiter(4);

type MetadataFetchResult = { kind: "ok"; metadata: PostMetadata } | { kind: "unsupported" } | { kind: "malformed" };

export function postMetadataQueryKey(uri: string | undefined) {
  return ["ipfs-post-metadata", uri] as const;
}

/**
 * Resolves post metadata from IPFS through approved gateways only. Cached by
 * URI forever (IPFS content is immutable); a new URI is a new cache key.
 */
export function usePostMetadata(metadataURI: string | undefined): PostMetadataState {
  const parsed = metadataURI ? parseIpfsUri(metadataURI) : null;
  const query = useQuery({
    queryKey: postMetadataQueryKey(parsed?.uri),
    enabled: Boolean(parsed),
    staleTime: Infinity,
    gcTime: 60 * 60_000,
    retry: (count, error) => !(error instanceof IpfsFetchError && error.kind === "malformed") && count < 1,
    queryFn: () =>
      metadataLimiter(async (): Promise<MetadataFetchResult> => {
        try {
          const json = await fetchIpfsJson(parsed!.uri, { timeoutMs: 8000, maxBytes: 32 * 1024, rounds: 1 });
          const result = parsePostMetadata(json);
          if (result.status === "ok") return { kind: "ok", metadata: result.metadata };
          if (result.status === "unsupported") return { kind: "unsupported" };
          return { kind: "malformed" };
        } catch (error) {
          if (error instanceof IpfsFetchError && (error.kind === "malformed" || error.kind === "too_large")) return { kind: "malformed" };
          throw error;
        }
      }),
  });

  if (!parsed) return { status: "invalid_uri" };
  if (query.isLoading) return { status: "loading" };
  if (query.isError) return { status: "unavailable", retry: () => void query.refetch() };
  const data = query.data;
  if (!data) return { status: "loading" };
  if (data.kind === "ok") return { status: "ok", metadata: data.metadata };
  if (data.kind === "unsupported") return { status: "unsupported" };
  return { status: "malformed", retry: () => void query.refetch() };
}

export function authorPostsQueryKey(author: string | undefined) {
  return ["author-posts", POST_REGISTRY.address, author?.toLowerCase()] as const;
}

/**
 * An author's posts, newest first, in bounded pages from PostRegistry.
 * Hidden posts are dropped from the list (they remain on-chain records).
 */
export function useAuthorPosts(author: `0x${string}` | undefined, pageSize: number = POST_LIMITS.pageSize) {
  const registry = usePostRegistry();
  const client = usePublicClient({ chainId: POST_REGISTRY.chainId });
  const activeCount = useReadContract({
    ...postContract,
    functionName: "getAuthorActivePostCount",
    args: author ? [author] : undefined,
    query: { enabled: registry.isReady && Boolean(author) },
  });

  const query = useInfiniteQuery({
    queryKey: [...authorPostsQueryKey(author), pageSize],
    enabled: registry.isReady && Boolean(author) && Boolean(client),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const page = await client!.readContract({
        ...postContract,
        address: POST_REGISTRY.address!,
        functionName: "getAuthorPosts",
        args: [author!, BigInt(pageParam), BigInt(pageSize)],
      });
      return { offset: pageParam, items: page.map(toOnChainPost) };
    },
    getNextPageParam: (last) => (last.items.length < pageSize ? undefined : last.offset + pageSize),
  });

  const posts = (query.data?.pages ?? []).flatMap((page) => page.items).filter((post) => !post.hidden);
  return {
    registryStatus: registry.status,
    posts,
    activeCount: activeCount.data !== undefined ? Number(activeCount.data) : null,
    isLoading: registry.status === "loading" || query.isLoading,
    isError: query.isError,
    hasMore: Boolean(query.hasNextPage),
    loadMore: () => void query.fetchNextPage(),
    isLoadingMore: query.isFetchingNextPage,
    refetch: () => {
      void query.refetch();
      void activeCount.refetch();
    },
  };
}

/**
 * The real transaction that created a post: remembered locally after
 * publishing, otherwise located on-chain with a bounded search. Only runs
 * when `enabled` (e.g. the verification panel is open).
 */
export function usePostCreationTx(post: OnChainPost | null, enabled: boolean) {
  const client = usePublicClient({ chainId: POST_REGISTRY.chainId });
  const query = useQuery({
    queryKey: ["post-creation-tx", POST_REGISTRY.address, post?.id.toString()],
    enabled: enabled && Boolean(post && client && POST_REGISTRY.address),
    staleTime: Infinity,
    retry: 0,
    queryFn: async () => {
      const remembered = recallPostTx(POST_REGISTRY.address!, post!.id);
      if (remembered) return remembered;
      return findPostCreationTx(client!, POST_REGISTRY.address!, post!.id, post!.createdAt, {
        deployBlock: POST_REGISTRY.deployBlock,
      });
    },
  });
  return { hash: query.data ?? null, isLoading: query.isLoading && enabled, isError: query.isError };
}
