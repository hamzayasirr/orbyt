"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { zeroAddress } from "viem";
import { useBytecode, useConfig, useConnection, usePublicClient, useReadContracts, useWriteContract } from "wagmi";
import { getConnection } from "wagmi/actions";
import { COMMENT_LIMITS, CONTENT_TYPE, SOCIAL_INTERACTIONS } from "@/config/interactions";
import { SignInError, useAuthSession } from "@/hooks/useAuthSession";
import { useIpfsDocument } from "@/hooks/useBounties";
import { parseCommentMetadata, type CommentMetadata } from "@/lib/interactions/metadata";
import {
  commentFlow,
  createIxCache,
  FlowError,
  hideCommentFlow,
  likeFlow,
  toOnChainComment,
  type FlowStage,
  type IxCall,
  type IxEnv,
} from "@/lib/interactions/workflows";
import { fetchIpfsJson } from "@/lib/storage/gateway";
import { uploadErrorMessage, UploadHttpError, uploadJsonDocument } from "@/lib/storage/clientUpload";

const ix = { address: SOCIAL_INTERACTIONS.address ?? undefined, abi: SOCIAL_INTERACTIONS.abi, chainId: SOCIAL_INTERACTIONS.chainId } as const;
const KEY = "ix";

export type IxStatus = "unconfigured" | "loading" | "rpc_error" | "no_contract" | "mismatch" | "ready";

/** Validates SocialInteractions: bytecode + links to the configured registries/escrow. */
export function useInteractionsContract() {
  const configured = Boolean(SOCIAL_INTERACTIONS.address);
  const bytecode = useBytecode({ address: ix.address, chainId: ix.chainId, query: { enabled: configured, staleTime: 5 * 60_000 } });
  const hasCode = Boolean(bytecode.data && bytecode.data !== "0x");
  const probe = useReadContracts({
    contracts: [
      { ...ix, functionName: "socialRegistry" },
      { ...ix, functionName: "postRegistry" },
      { ...ix, functionName: "bountyEscrow" },
    ],
    allowFailure: false,
    query: { enabled: configured && hasCode, staleTime: 5 * 60_000 },
  });
  let status: IxStatus;
  if (!configured) status = "unconfigured";
  else if (bytecode.isError) status = "rpc_error";
  else if (bytecode.isLoading) status = "loading";
  else if (!hasCode) status = "no_contract";
  else if (probe.isError) status = "mismatch";
  else if (probe.isLoading || !probe.data) status = "loading";
  else {
    const same = (a: string, b: string | null) => Boolean(b) && a.toLowerCase() === b!.toLowerCase();
    const [social, posts, escrow] = probe.data;
    const e = SOCIAL_INTERACTIONS.expected;
    status = same(social, e.socialRegistry) && same(posts, e.postRegistry) && same(escrow, e.bountyEscrow) ? "ready" : "mismatch";
  }
  return { status, isReady: status === "ready" };
}

export function engagementKey(contentType: number, contentId: bigint) {
  return [KEY, "engagement", SOCIAL_INTERACTIONS.address, contentType, contentId.toString()] as const;
}

/**
 * Like count, active comment/reply count and the connected wallet's liked
 * state for one target, in one call (`getEngagement`). Calls made in the same
 * tick are batched by the HTTP transport, so a feed page costs one request.
 */
export function useEngagement(contentType: number, contentId: bigint) {
  const contract = useInteractionsContract();
  const client = usePublicClient({ chainId: SOCIAL_INTERACTIONS.chainId });
  const { address } = useConnection();
  const query = useQuery({
    queryKey: [...engagementKey(contentType, contentId), address?.toLowerCase() ?? "anon"],
    enabled: contract.isReady && Boolean(client),
    staleTime: 30_000,
    queryFn: async () => {
      const [likeCount, commentCount, liked] = await client!.readContract({
        ...ix,
        address: SOCIAL_INTERACTIONS.address!,
        functionName: "getEngagement",
        args: [contentType, contentId, address ?? zeroAddress],
      });
      return { likeCount: Number(likeCount), commentCount: Number(commentCount), liked };
    },
  });
  return { status: contract.status, data: query.data ?? null, isLoading: query.isLoading };
}

export function commentsKey(contentType: number, contentId: bigint) {
  return [KEY, "comments", SOCIAL_INTERACTIONS.address, contentType, contentId.toString()] as const;
}
export function repliesKey(rootId: bigint) {
  return [KEY, "replies", SOCIAL_INTERACTIONS.address, rootId.toString()] as const;
}

/** Top-level comments, newest first (bounded pages). */
export function useComments(contentType: number, contentId: bigint) {
  const contract = useInteractionsContract();
  const client = usePublicClient({ chainId: SOCIAL_INTERACTIONS.chainId });
  const size = COMMENT_LIMITS.pageSize;
  const query = useInfiniteQuery({
    queryKey: commentsKey(contentType, contentId),
    enabled: contract.isReady && Boolean(client),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const rows = await client!.readContract({
        ...ix,
        address: SOCIAL_INTERACTIONS.address!,
        functionName: "getComments",
        args: [contentType, contentId, BigInt(pageParam), BigInt(size)],
      });
      return { offset: pageParam, items: rows.map(toOnChainComment) };
    },
    getNextPageParam: (last) => (last.items.length < size ? undefined : last.offset + size),
  });
  return {
    status: contract.status,
    comments: (query.data?.pages ?? []).flatMap((page) => page.items),
    isLoading: contract.status === "loading" || query.isLoading,
    isError: query.isError,
    hasMore: Boolean(query.hasNextPage),
    loadMore: () => void query.fetchNextPage(),
    isLoadingMore: query.isFetchingNextPage,
    refetch: () => void query.refetch(),
  };
}

/** Replies in one thread, oldest first; only fetched when expanded. */
export function useReplies(rootId: bigint, enabled: boolean) {
  const contract = useInteractionsContract();
  const client = usePublicClient({ chainId: SOCIAL_INTERACTIONS.chainId });
  const size = COMMENT_LIMITS.repliesPageSize;
  const query = useInfiniteQuery({
    queryKey: repliesKey(rootId),
    enabled: enabled && contract.isReady && Boolean(client),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const rows = await client!.readContract({
        ...ix,
        address: SOCIAL_INTERACTIONS.address!,
        functionName: "getReplies",
        args: [rootId, BigInt(pageParam), BigInt(size)],
      });
      return { offset: pageParam, items: rows.map(toOnChainComment) };
    },
    getNextPageParam: (last) => (last.items.length < size ? undefined : last.offset + size),
  });
  return {
    replies: (query.data?.pages ?? []).flatMap((page) => page.items),
    isLoading: query.isLoading,
    isError: query.isError,
    hasMore: Boolean(query.hasNextPage),
    loadMore: () => void query.fetchNextPage(),
    isLoadingMore: query.isFetchingNextPage,
    refetch: () => void query.refetch(),
  };
}

/** One comment record (e.g. the comment a reply answers). */
export function useCommentRecord(commentId: bigint | null) {
  const contract = useInteractionsContract();
  const client = usePublicClient({ chainId: SOCIAL_INTERACTIONS.chainId });
  const query = useQuery({
    queryKey: [KEY, "comment", SOCIAL_INTERACTIONS.address, commentId?.toString()],
    enabled: contract.isReady && Boolean(client) && Boolean(commentId),
    staleTime: 60_000,
    queryFn: async () =>
      toOnChainComment(await client!.readContract({ ...ix, address: SOCIAL_INTERACTIONS.address!, functionName: "getComment", args: [commentId!] })),
  });
  return query.data ?? null;
}

export function useCommentMetadata(uri: string | undefined) {
  return useIpfsDocument<CommentMetadata>("ipfs-comment-metadata", uri, (input) => {
    const parsed = parseCommentMetadata(input);
    return parsed.status === "ok" ? { status: "ok", value: parsed.value } : { status: parsed.status };
  });
}

// ------------------------------------------------------------------ actions

let ixInFlight = false;

function toFlowError(error: unknown): FlowError {
  if (error instanceof FlowError) return error;
  if (error instanceof UploadHttpError) {
    const mapped = uploadErrorMessage(error);
    return new FlowError(mapped.code === "rate_limited" ? "upload_failed" : mapped.code, mapped.message);
  }
  return new FlowError("unknown", "Something went wrong. Please try again.");
}

/** Shared wiring for interaction transactions (one flow at a time per tab). */
export function useInteractionFlow() {
  const config = useConfig();
  const { address, chainId } = useConnection();
  const client = usePublicClient({ chainId: SOCIAL_INTERACTIONS.chainId });
  const write = useWriteContract();
  const auth = useAuthSession();
  const queryClient = useQueryClient();
  const cache = useRef(createIxCache());
  const [stage, setStage] = useState<FlowStage | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    cache.current = createIxCache();
  }, [address, chainId]);

  const run = useCallback(
    async <T,>(task: (env: IxEnv) => Promise<T>, invalidate: ReadonlyArray<readonly unknown[]>): Promise<T | null> => {
      if (ixInFlight) {
        setError({ code: "busy", message: "Another action is still confirming." });
        return null;
      }
      if (!address || !client || !SOCIAL_INTERACTIONS.address) {
        setError({ code: "not_connected", message: "Connect your wallet to continue." });
        return null;
      }
      const base = { address: SOCIAL_INTERACTIONS.address, abi: SOCIAL_INTERACTIONS.abi } as const;
      const env: IxEnv = {
        account: address,
        expectedChainId: SOCIAL_INTERACTIONS.chainId,
        contract: SOCIAL_INTERACTIONS.address,
        getCurrent: () => {
          const live = getConnection(config);
          return { account: live.address, chainId: live.chainId };
        },
        hasSession: () => auth.hasFreshSession(),
        signIn: async () => {
          try {
            await auth.signIn();
          } catch (e) {
            if (e instanceof SignInError) {
              throw new FlowError(e.code === "rejected" ? "auth_rejected" : e.code === "unavailable" ? "unavailable" : "auth_failed", e.code === "rejected" ? "You declined the sign-in request." : e.message);
            }
            throw e;
          }
        },
        uploadMetadata: (json) => uploadJsonDocument("/api/storage/comment-metadata", json).catch((e) => Promise.reject(toFlowError(e))),
        fetchMetadata: (uri) => fetchIpfsJson(uri, { timeoutMs: 8000, maxBytes: 8 * 1024, rounds: 1 }),
        simulate: async (call: IxCall) => {
          await client.simulateContract({ ...base, account: address, ...call } as never);
        },
        estimate: async (call: IxCall) => {
          const [gas, fees] = await Promise.all([client.estimateContractGas({ ...base, account: address, ...call } as never), client.estimateFeesPerGas()]);
          const padded = (gas * BigInt(125)) / BigInt(100);
          return { gas: padded, fee: padded * (fees.maxFeePerGas ?? fees.gasPrice ?? BigInt(0)) };
        },
        getAvaxBalance: () => client.getBalance({ address }),
        submit: (call: IxCall, gas: bigint) => write.mutateAsync({ ...base, ...call, chainId: SOCIAL_INTERACTIONS.chainId, gas } as never),
        waitForReceipt: (hash) => client.waitForTransactionReceipt({ hash, timeout: 90_000 }),
        readLiked: (contentType, contentId, blockNumber) =>
          client.readContract({ ...base, functionName: "hasLiked", args: [contentType, contentId, address], blockNumber }),
        readComment: async (commentId, blockNumber) =>
          toOnChainComment(await client.readContract({ ...base, functionName: "getComment", args: [commentId], ...(blockNumber ? { blockNumber } : {}) })),
        onStage: (next) => setStage(next),
      };
      ixInFlight = true;
      setBusy(true);
      setError(null);
      try {
        const result = await task(env);
        // Targeted refresh: only the affected engagement/discussion queries.
        await Promise.all(invalidate.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
        setStage(null);
        return result;
      } catch (e) {
        const known = toFlowError(e);
        setError({ code: known.code, message: known.message });
        return null;
      } finally {
        ixInFlight = false;
        setBusy(false);
      }
    },
    [address, client, config, auth, write, queryClient]
  );

  return { run, cache, stage, error, busy, clearError: () => setError(null), hasPending: () => cache.current.pending !== null };
}

/** Like / unlike a post, bounty or comment. */
export function useLikeAction(contentType: number, contentId: bigint) {
  const flow = useInteractionFlow();
  const toggle = useCallback(
    (like: boolean) => flow.run((env) => likeFlow({ contentType, contentId, like }, env, flow.cache.current), [engagementKey(contentType, contentId)]),
    [flow, contentType, contentId]
  );
  return { ...flow, toggle };
}

/** Comment on a post/bounty, or reply inside a thread. */
export function useCommentAction(contentType: number, contentId: bigint) {
  const flow = useInteractionFlow();
  const submit = useCallback(
    (text: string, parentCommentId: bigint, threadRootId: bigint) =>
      flow.run(
        (env) => commentFlow({ contentType, contentId, text, parentCommentId }, env, flow.cache.current),
        [
          commentsKey(contentType, contentId),
          engagementKey(contentType, contentId),
          ...(threadRootId > BigInt(0) ? [repliesKey(threadRootId), engagementKey(CONTENT_TYPE.comment, threadRootId)] : []),
        ]
      ),
    [flow, contentType, contentId]
  );
  return { ...flow, submit };
}

/** Hide one's own comment. */
export function useHideComment(contentType: number, contentId: bigint) {
  const flow = useInteractionFlow();
  const hide = useCallback(
    (commentId: bigint, threadRootId: bigint) =>
      flow.run(
        (env) => hideCommentFlow(commentId, env, flow.cache.current),
        [
          commentsKey(contentType, contentId),
          engagementKey(contentType, contentId),
          ...(threadRootId > BigInt(0) ? [repliesKey(threadRootId), engagementKey(CONTENT_TYPE.comment, threadRootId)] : []),
        ]
      ),
    [flow, contentType, contentId]
  );
  return { ...flow, hide };
}
