"use client";

import { useInfiniteQuery, useQueries, useQuery } from "@tanstack/react-query";
import { useBytecode, usePublicClient, useReadContract, useReadContracts } from "wagmi";
import { BOUNTY_ESCROW, BOUNTY_LIMITS } from "@/config/bounties";
import { findBountyEventTx, recallBountyTx, toOnChainBounty, toOnChainSubmission } from "@/lib/bounties/chain";
import { parseBountyMetadata, parseSubmissionMetadata, type DocParseResult } from "@/lib/bounties/metadata";
import { fetchIpfsJson, IpfsFetchError } from "@/lib/storage/gateway";
import { parseIpfsUri } from "@/lib/storage/ipfs";
import { createLimiter } from "@/lib/utils/limit";
import type { BountyMetadata, OnChainBounty, SubmissionMetadata } from "@/types/bounty";

const escrow = { address: BOUNTY_ESCROW.address ?? undefined, abi: BOUNTY_ESCROW.abi, chainId: BOUNTY_ESCROW.chainId } as const;

export type EscrowStatus = "unconfigured" | "loading" | "rpc_error" | "no_contract" | "mismatch" | "ready";

export const ESCROW_STATUS_MESSAGE: Record<Exclude<EscrowStatus, "ready" | "loading">, string> = {
  unconfigured: "Bounties aren't live yet. The escrow contract still needs to be deployed.",
  no_contract: "Bounties are temporarily unavailable (escrow not found on Avalanche Fuji).",
  mismatch: "Bounties are temporarily unavailable (unexpected escrow contract).",
  rpc_error: "Couldn't reach Avalanche Fuji to load bounties. Try again shortly.",
};

/** Validates the configured BountyEscrow: bytecode + linked ORBT token and SocialRegistry + rules. */
export function useBountyEscrow() {
  const configured = Boolean(BOUNTY_ESCROW.address);
  const bytecode = useBytecode({ address: escrow.address, chainId: escrow.chainId, query: { enabled: configured, staleTime: 5 * 60_000 } });
  const hasCode = Boolean(bytecode.data && bytecode.data !== "0x");
  const probe = useReadContracts({
    contracts: [
      { ...escrow, functionName: "rewardToken" },
      { ...escrow, functionName: "socialRegistry" },
      { ...escrow, functionName: "REVIEW_PERIOD" },
    ],
    allowFailure: false,
    query: { enabled: configured && hasCode, staleTime: 5 * 60_000 },
  });

  let status: EscrowStatus;
  if (!configured) status = "unconfigured";
  else if (bytecode.isError) status = "rpc_error";
  else if (bytecode.isLoading) status = "loading";
  else if (!hasCode) status = "no_contract";
  else if (probe.isError) status = "mismatch";
  else if (probe.isLoading || !probe.data) status = "loading";
  else {
    const [token, registry, review] = probe.data;
    const same = (a: string, b: string | null) => Boolean(b) && a.toLowerCase() === b!.toLowerCase();
    status =
      same(token, BOUNTY_ESCROW.expectedToken) && same(registry, BOUNTY_ESCROW.expectedSocialRegistry) && Number(review) === BOUNTY_ESCROW.reviewPeriodSeconds
        ? "ready"
        : "mismatch";
  }
  return { status, isReady: status === "ready" };
}

export function bountyQueryKey(bountyId: bigint | null) {
  return ["bounty", BOUNTY_ESCROW.address, bountyId?.toString()] as const;
}

export type BountyRecordState =
  | { status: "unavailable"; reason: Exclude<EscrowStatus, "ready" | "loading"> }
  | { status: "loading" }
  | { status: "error"; retry: () => void }
  | { status: "not_found" }
  | { status: "ok"; bounty: OnChainBounty; refetch: () => void };

/** One bounty record (no wallet needed). */
export function useBountyRecord(bountyId: bigint | null): BountyRecordState {
  const contract = useBountyEscrow();
  const client = usePublicClient({ chainId: BOUNTY_ESCROW.chainId });
  const query = useQuery({
    queryKey: bountyQueryKey(bountyId),
    enabled: contract.isReady && bountyId !== null && Boolean(client),
    refetchInterval: 30_000,
    queryFn: async () => {
      const exists = await client!.readContract({ ...escrow, address: BOUNTY_ESCROW.address!, functionName: "bountyExists", args: [bountyId!] });
      if (!exists) return null;
      return toOnChainBounty(await client!.readContract({ ...escrow, address: BOUNTY_ESCROW.address!, functionName: "getBounty", args: [bountyId!] }));
    },
  });
  if (contract.status === "loading") return { status: "loading" };
  if (contract.status !== "ready") return { status: "unavailable", reason: contract.status };
  if (query.isLoading) return { status: "loading" };
  if (query.isError) return { status: "error", retry: () => void query.refetch() };
  if (query.data === null || query.data === undefined) return { status: "not_found" };
  return { status: "ok", bounty: query.data, refetch: () => void query.refetch() };
}

export type BountyListSource = { kind: "all" } | { kind: "creator"; address: `0x${string}` };

/** Newest-first bounty pages (all bounties or one creator's). */
export function useBountyList(source: BountyListSource | null) {
  const contract = useBountyEscrow();
  const client = usePublicClient({ chainId: BOUNTY_ESCROW.chainId });
  const size = BOUNTY_LIMITS.pageSize;
  const query = useInfiniteQuery({
    queryKey: ["bounty-list", BOUNTY_ESCROW.address, source?.kind, source?.kind === "creator" ? source.address.toLowerCase() : null],
    enabled: contract.isReady && Boolean(source) && Boolean(client),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const base = { ...escrow, address: BOUNTY_ESCROW.address! };
      const page =
        source!.kind === "all"
          ? await client!.readContract({ ...base, functionName: "getBounties", args: [BigInt(pageParam), BigInt(size)] })
          : await client!.readContract({ ...base, functionName: "getCreatorBounties", args: [source!.address, BigInt(pageParam), BigInt(size)] });
      return { offset: pageParam, items: page.map(toOnChainBounty) };
    },
    getNextPageParam: (last) => (last.items.length < size ? undefined : last.offset + size),
  });
  return {
    escrowStatus: contract.status,
    bounties: (query.data?.pages ?? []).flatMap((page) => page.items),
    isLoading: contract.status === "loading" || (Boolean(source) && query.isLoading),
    isError: query.isError,
    hasMore: Boolean(query.hasNextPage),
    loadMore: () => void query.fetchNextPage(),
    isLoadingMore: query.isFetchingNextPage,
    refetch: () => void query.refetch(),
  };
}

/** A wallet's submissions, newest first (bounded pages). */
export function useSubmitterSubmissions(address: `0x${string}` | undefined) {
  const contract = useBountyEscrow();
  const client = usePublicClient({ chainId: BOUNTY_ESCROW.chainId });
  const size = BOUNTY_LIMITS.pageSize;
  const query = useInfiniteQuery({
    queryKey: ["submitter-submissions", BOUNTY_ESCROW.address, address?.toLowerCase()],
    enabled: contract.isReady && Boolean(address) && Boolean(client),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const page = await client!.readContract({
        ...escrow,
        address: BOUNTY_ESCROW.address!,
        functionName: "getSubmitterSubmissions",
        args: [address!, BigInt(pageParam), BigInt(size)],
      });
      return { offset: pageParam, items: page.map(toOnChainSubmission) };
    },
    getNextPageParam: (last) => (last.items.length < size ? undefined : last.offset + size),
  });
  return {
    escrowStatus: contract.status,
    submissions: (query.data?.pages ?? []).flatMap((page) => page.items),
    isLoading: contract.status === "loading" || (Boolean(address) && query.isLoading),
    isError: query.isError,
    hasMore: Boolean(query.hasNextPage),
    loadMore: () => void query.fetchNextPage(),
    isLoadingMore: query.isFetchingNextPage,
    refetch: () => void query.refetch(),
  };
}

/** A bounty's submissions, oldest first (bounded pages). */
export function useBountySubmissions(bountyId: bigint | null, enabled = true) {
  const contract = useBountyEscrow();
  const client = usePublicClient({ chainId: BOUNTY_ESCROW.chainId });
  const size = BOUNTY_LIMITS.submissionsPageSize;
  const query = useInfiniteQuery({
    queryKey: ["bounty-submissions", BOUNTY_ESCROW.address, bountyId?.toString()],
    enabled: enabled && contract.isReady && bountyId !== null && Boolean(client),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const page = await client!.readContract({
        ...escrow,
        address: BOUNTY_ESCROW.address!,
        functionName: "getBountySubmissions",
        args: [bountyId!, BigInt(pageParam), BigInt(size)],
      });
      return { offset: pageParam, items: page.map(toOnChainSubmission) };
    },
    getNextPageParam: (last) => (last.items.length < size ? undefined : last.offset + size),
  });
  return {
    submissions: (query.data?.pages ?? []).flatMap((page) => page.items),
    isLoading: query.isLoading,
    isError: query.isError,
    hasMore: Boolean(query.hasNextPage),
    loadMore: () => void query.fetchNextPage(),
    isLoadingMore: query.isFetchingNextPage,
    refetch: () => void query.refetch(),
  };
}

/** The connected wallet's submission ID for a bounty (0n = none). */
export function useMySubmissionId(bountyId: bigint | null, address: `0x${string}` | undefined) {
  const contract = useBountyEscrow();
  const query = useReadContract({
    ...escrow,
    functionName: "getSubmissionId",
    args: bountyId !== null && address ? [bountyId, address] : undefined,
    query: { enabled: contract.isReady && bountyId !== null && Boolean(address) },
  });
  return { submissionId: query.data ?? null, isLoading: query.isLoading, refetch: () => void query.refetch() };
}

/** One submission by ID. */
export function useSubmissionRecord(submissionId: bigint | null) {
  const contract = useBountyEscrow();
  const query = useReadContract({
    ...escrow,
    functionName: "getSubmission",
    args: submissionId ? [submissionId] : undefined,
    query: { enabled: contract.isReady && Boolean(submissionId) },
  });
  return { submission: query.data ? toOnChainSubmission(query.data) : null, isLoading: query.isLoading, isError: query.isError };
}

const metadataLimiter = createLimiter(4);

export type DocState<T> =
  | { status: "invalid_uri" }
  | { status: "loading" }
  | { status: "ok"; value: T }
  | { status: "unavailable"; retry: () => void }
  | { status: "malformed" }
  | { status: "unsupported" };

export function useIpfsDocument<T>(key: string, uri: string | undefined, parse: (input: unknown) => DocParseResult<T>): DocState<T> {
  const parsed = uri ? parseIpfsUri(uri) : null;
  const query = useQuery({
    queryKey: [key, parsed?.uri],
    enabled: Boolean(parsed),
    staleTime: Infinity,
    gcTime: 60 * 60_000,
    retry: 1,
    queryFn: () =>
      metadataLimiter(async (): Promise<DocParseResult<T>> => {
        try {
          return parse(await fetchIpfsJson(parsed!.uri, { timeoutMs: 8000, maxBytes: 48 * 1024, rounds: 1 }));
        } catch (error) {
          if (error instanceof IpfsFetchError && (error.kind === "malformed" || error.kind === "too_large")) return { status: "malformed" };
          throw error;
        }
      }),
  });
  if (!parsed) return { status: "invalid_uri" };
  if (query.isLoading) return { status: "loading" };
  if (query.isError) return { status: "unavailable", retry: () => void query.refetch() };
  if (!query.data) return { status: "loading" };
  return query.data.status === "ok" ? { status: "ok", value: query.data.value } : { status: query.data.status };
}

export const bountyMetadataKey = "ipfs-bounty-metadata";
export const submissionMetadataKey = "ipfs-submission-metadata";

/**
 * Metadata for every loaded bounty (shared cache with useBountyMetadata), so
 * the marketplace can filter by category and search titles/descriptions of
 * the loaded results. Fetches go through the same concurrency limiter.
 */
export function useBountyMetadataMap(bounties: OnChainBounty[]): Map<string, DocState<BountyMetadata>> {
  const results = useQueries({
    queries: bounties.map((bounty) => {
      const parsed = parseIpfsUri(bounty.metadataURI);
      return {
        queryKey: [bountyMetadataKey, parsed?.uri],
        enabled: Boolean(parsed),
        staleTime: Infinity,
        gcTime: 60 * 60_000,
        retry: 1,
        queryFn: () =>
          metadataLimiter(async (): Promise<DocParseResult<BountyMetadata>> => {
            try {
              return parseBountyMetadata(await fetchIpfsJson(parsed!.uri, { timeoutMs: 8000, maxBytes: 48 * 1024, rounds: 1 }));
            } catch (error) {
              if (error instanceof IpfsFetchError && (error.kind === "malformed" || error.kind === "too_large")) return { status: "malformed" as const };
              throw error;
            }
          }),
      };
    }),
  });
  const map = new Map<string, DocState<BountyMetadata>>();
  bounties.forEach((bounty, index) => {
    const query = results[index];
    const key = bounty.id.toString();
    if (!parseIpfsUri(bounty.metadataURI)) map.set(key, { status: "invalid_uri" });
    else if (query.isLoading || !query.data) map.set(key, query.isError ? { status: "unavailable", retry: () => void query.refetch() } : { status: "loading" });
    else map.set(key, query.data.status === "ok" ? { status: "ok", value: query.data.value } : { status: query.data.status });
  });
  return map;
}

export function useBountyMetadata(uri: string | undefined) {
  return useIpfsDocument<BountyMetadata>(bountyMetadataKey, uri, parseBountyMetadata);
}

export function useSubmissionMetadata(uri: string | undefined) {
  return useIpfsDocument<SubmissionMetadata>(submissionMetadataKey, uri, parseSubmissionMetadata);
}

/**
 * Real transaction of a bounty event: remembered after acting in this
 * browser, otherwise located on-chain (bounded search). Lazy via `enabled`.
 */
export function useBountyEventTx(bounty: OnChainBounty | null, kind: "BountyCreated" | "WinnerSelected" | "BountyRefunded", enabled: boolean) {
  const client = usePublicClient({ chainId: BOUNTY_ESCROW.chainId });
  const timestamp = !bounty ? 0 : kind === "BountyCreated" ? bounty.createdAt : bounty.settledAt;
  const query = useQuery({
    queryKey: ["bounty-event-tx", BOUNTY_ESCROW.address, bounty?.id.toString(), kind],
    enabled: enabled && Boolean(bounty && client && timestamp),
    staleTime: Infinity,
    retry: 0,
    queryFn: async () => recallBountyTx(bounty!.id, kind) ?? findBountyEventTx(client!, bounty!.id, kind, timestamp),
  });
  return { hash: query.data ?? null, isLoading: enabled && query.isLoading };
}
