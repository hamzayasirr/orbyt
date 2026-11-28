"use client";

import { useQuery } from "@tanstack/react-query";
import { parseProfileMetadata } from "@/lib/identity/profileMetadata";
import { fetchIpfsJson, IpfsFetchError } from "@/lib/storage/gateway";
import { parseIpfsUri } from "@/lib/storage/ipfs";
import type { OnChainProfile, ProfileMetadata } from "@/types/profile";

export type MetadataState =
  | { status: "none" } // profile has no metadata URI yet
  | { status: "invalid_uri" }
  | { status: "loading" }
  | { status: "ok"; metadata: ProfileMetadata }
  | { status: "unavailable"; retry: () => void } // gateway timeout / not found
  | { status: "malformed"; retry: () => void }
  | { status: "unsupported" };

type FetchResult =
  | { kind: "ok"; metadata: ProfileMetadata }
  | { kind: "unsupported" }
  | { kind: "malformed" };

/**
 * Resolves a profile metadata URI from IPFS (client-side, approved gateways
 * only). IPFS content is immutable, so results are cached by URI forever; a
 * new on-chain URI is simply a new query key.
 */
export function useProfileMetadata(metadataURI: string | undefined): MetadataState {
  const parsed = metadataURI ? parseIpfsUri(metadataURI) : null;

  const query = useQuery({
    queryKey: ["ipfs-profile-metadata", parsed?.uri],
    enabled: Boolean(parsed),
    staleTime: Infinity,
    gcTime: 60 * 60_000,
    retry: (count, error) => !(error instanceof IpfsFetchError && error.kind === "malformed") && count < 1,
    queryFn: async (): Promise<FetchResult> => {
      try {
        const json = await fetchIpfsJson(parsed!.uri, { timeoutMs: 8000, rounds: 1 });
        const result = parseProfileMetadata(json);
        if (result.status === "ok") return { kind: "ok", metadata: result.metadata };
        if (result.status === "unsupported") return { kind: "unsupported" };
        return { kind: "malformed" };
      } catch (error) {
        if (error instanceof IpfsFetchError && (error.kind === "malformed" || error.kind === "too_large")) {
          return { kind: "malformed" };
        }
        throw error;
      }
    },
  });

  if (!metadataURI) return { status: "none" };
  if (!parsed) return { status: "invalid_uri" };
  if (query.isLoading) return { status: "loading" };
  if (query.isError) return { status: "unavailable", retry: () => void query.refetch() };
  const data = query.data;
  if (!data) return { status: "loading" };
  if (data.kind === "ok") return { status: "ok", metadata: data.metadata };
  if (data.kind === "unsupported") return { status: "unsupported" };
  return { status: "malformed", retry: () => void query.refetch() };
}

/** On-chain identity + (optional) metadata; identity always wins. */
export function useResolvedProfile(profile: OnChainProfile | null) {
  const metadataState = useProfileMetadata(profile?.metadataURI || undefined);
  const metadata = metadataState.status === "ok" ? metadataState.metadata : null;
  return {
    metadataState,
    metadata,
    displayName: metadata?.displayName || null,
    avatarUri: metadata?.avatar,
    coverUri: metadata?.coverImage,
  };
}
