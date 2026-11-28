"use client";

import { zeroAddress } from "viem";
import { useBytecode, useReadContract, useReadContracts } from "wagmi";
import { SOCIAL_REGISTRY } from "@/config/registry";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import {
  normalizeUsernameInput,
  USERNAME_ERROR_MESSAGE,
  validateUsernameFormat,
} from "@/lib/identity/username";
import type { OnChainProfile, ProfileRegistrationState, RegistryStatus } from "@/types/profile";

const registryContract = {
  address: SOCIAL_REGISTRY.address ?? undefined,
  abi: SOCIAL_REGISTRY.abi,
  chainId: SOCIAL_REGISTRY.chainId,
} as const;

/**
 * Validates the configured SocialRegistry on Fuji: bytecode exists and the
 * expected read functions return the expected rule constants.
 */
export function useRegistryContract() {
  const configured = Boolean(SOCIAL_REGISTRY.address);

  const bytecode = useBytecode({
    address: SOCIAL_REGISTRY.address ?? undefined,
    chainId: SOCIAL_REGISTRY.chainId,
    query: { enabled: configured, staleTime: 5 * 60_000 },
  });
  const hasCode = Boolean(bytecode.data && bytecode.data !== "0x");

  const probe = useReadContracts({
    contracts: [
      { ...registryContract, functionName: "MIN_USERNAME_LENGTH" },
      { ...registryContract, functionName: "MAX_USERNAME_LENGTH" },
      { ...registryContract, functionName: "isValidUsername", args: ["orbyt_user"] },
      { ...registryContract, functionName: "isValidUsername", args: ["Not Valid"] },
    ],
    allowFailure: false,
    query: { enabled: configured && hasCode, staleTime: 5 * 60_000 },
  });

  let status: RegistryStatus;
  if (!configured) status = "unconfigured";
  else if (bytecode.isError) status = "rpc_error";
  else if (bytecode.isLoading) status = "loading";
  else if (!hasCode) status = "no_contract";
  else if (probe.isError) status = "mismatch"; // calls revert => not a SocialRegistry
  else if (probe.isLoading || !probe.data) status = "loading";
  else {
    const [min, max, validSample, invalidSample] = probe.data;
    status =
      min === BigInt(3) && max === BigInt(24) && validSample === true && invalidSample === false
        ? "ready"
        : "mismatch";
  }

  return {
    status,
    isReady: status === "ready",
    refetch: () => {
      void bytecode.refetch();
      void probe.refetch();
    },
  };
}

export const REGISTRY_STATUS_MESSAGE: Record<Exclude<RegistryStatus, "ready" | "loading">, string> = {
  unconfigured: "Profiles aren't available yet. Check back soon.",
  no_contract: "Profiles are temporarily unavailable (registry not found on Avalanche Fuji).",
  mismatch: "Profiles are temporarily unavailable (unexpected registry contract).",
  rpc_error: "Couldn't reach Avalanche Fuji to load profiles. Try again shortly.",
};

type RawProfile = {
  username: string;
  metadataURI: string;
  registeredAt: bigint;
  exists: boolean;
};

function toOnChainProfile(owner: `0x${string}`, raw: RawProfile | undefined): OnChainProfile | null {
  if (!raw || !raw.exists) return null;
  return {
    owner,
    username: raw.username,
    metadataURI: raw.metadataURI,
    registeredAt: Number(raw.registeredAt),
  };
}

/** Profile for a wallet address. `profile === null` only when the chain says "no profile". */
export function useProfileByAddress(address: `0x${string}` | undefined) {
  const registry = useRegistryContract();
  const query = useReadContract({
    ...registryContract,
    functionName: "getProfile",
    args: address ? [address] : undefined,
    query: { enabled: registry.isReady && Boolean(address) },
  });

  return {
    registryStatus: registry.status,
    profile: address && query.data ? toOnChainProfile(address, query.data as RawProfile) : null,
    isLoading: registry.status === "loading" || query.isLoading,
    isError: query.isError,
    isFetched: query.isFetched,
    refetch: query.refetch,
  };
}

/** Public profile by canonical username: username -> owner -> profile. */
export function useProfileByUsername(username: string) {
  const registry = useRegistryContract();
  const owner = useReadContract({
    ...registryContract,
    functionName: "getAddressByUsername",
    args: [username],
    query: { enabled: registry.isReady && username.length > 0 },
  });
  const ownerAddress = owner.data && owner.data !== zeroAddress ? owner.data : undefined;
  const profile = useProfileByAddress(ownerAddress);

  return {
    registryStatus: registry.status,
    notFound: owner.isFetched && !owner.isError && !ownerAddress,
    profile: profile.profile,
    isLoading: registry.status === "loading" || owner.isLoading || (Boolean(ownerAddress) && profile.isLoading),
    isError: owner.isError || profile.isError,
    refetch: () => {
      void owner.refetch();
      void profile.refetch();
    },
  };
}

export type UsernameAvailabilityState =
  | { status: "empty"; message: string }
  | { status: "invalid"; message: string }
  | { status: "checking"; message: string }
  | { status: "available"; message: string }
  | { status: "taken"; message: string }
  | { status: "registry_unavailable"; message: string }
  | { status: "error"; message: string };

/**
 * Live availability for a username being typed. Local format check first,
 * then a debounced on-chain `isUsernameAvailable` read. Not a reservation.
 */
export function useUsernameAvailability(rawInput: string) {
  const username = normalizeUsernameInput(rawInput);
  const formatError = validateUsernameFormat(username);
  const debounced = useDebouncedValue(username, 400);
  const registry = useRegistryContract();
  const settled = debounced === username;

  const query = useReadContract({
    ...registryContract,
    functionName: "isUsernameAvailable",
    args: [debounced],
    query: {
      enabled: registry.isReady && !formatError && settled,
      staleTime: 5_000,
    },
  });

  let state: UsernameAvailabilityState;
  if (formatError === "empty") state = { status: "empty", message: "Enter a username." };
  else if (formatError) state = { status: "invalid", message: USERNAME_ERROR_MESSAGE[formatError] };
  else if (registry.status !== "ready" && registry.status !== "loading")
    state = { status: "registry_unavailable", message: REGISTRY_STATUS_MESSAGE[registry.status] };
  else if (!settled || registry.status === "loading" || query.isLoading || query.isFetching)
    state = { status: "checking", message: "Checking availability…" };
  else if (query.isError) state = { status: "error", message: "Couldn't check availability. Try again." };
  else if (query.data === true) state = { status: "available", message: `@${username} is available` };
  else state = { status: "taken", message: `@${username} is already taken` };

  return { username, state, recheck: query.refetch };
}

/** Registration state of the connected wallet (never guesses on errors). */
export function useMyProfile(): ProfileRegistrationState {
  const identity = useWalletIdentity();
  const registry = useRegistryContract();
  const lookup = useProfileByAddress(identity.address);

  if (!identity.isConnected || !identity.address) return { status: "disconnected" };
  if (registry.status === "loading") return { status: "loading" };
  if (registry.status !== "ready") return { status: "registry_unavailable", reason: registry.status };
  if (lookup.isLoading) return { status: "loading" };
  if (lookup.isError) return { status: "error", retry: () => void lookup.refetch() };
  if (!lookup.isFetched) return { status: "loading" };
  if (lookup.profile) return { status: "registered", profile: lookup.profile };
  if (!identity.isSupportedNetwork) return { status: "unsupported_network" };
  return { status: "unregistered", address: identity.address };
}
