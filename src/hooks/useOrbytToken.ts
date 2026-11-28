"use client";

import { useBytecode, useConnection, useReadContract, useReadContracts } from "wagmi";
import { ORBYT_TOKEN } from "@/config/token";
import { formatTokenAmount } from "@/lib/blockchain/format";

export type TokenContractStatus =
  | "unconfigured" // no NEXT_PUBLIC_ORBYT_TOKEN_ADDRESS
  | "loading"
  | "no_contract" // address has no bytecode on Fuji
  | "mismatch" // contract exists but metadata isn't ORBYT/ORBT/18
  | "rpc_error"
  | "ready";

const tokenContract = {
  address: ORBYT_TOKEN.address ?? undefined,
  abi: ORBYT_TOKEN.abi,
  chainId: ORBYT_TOKEN.chainId,
} as const;

/**
 * Validates the configured ORBT contract on Fuji (bytecode + metadata) and
 * returns live metadata. Nothing is read when no address is configured.
 */
export function useOrbytTokenContract() {
  const configured = Boolean(ORBYT_TOKEN.address);

  const bytecode = useBytecode({
    address: ORBYT_TOKEN.address ?? undefined,
    chainId: ORBYT_TOKEN.chainId,
    query: { enabled: configured, staleTime: 5 * 60_000 },
  });
  const hasCode = Boolean(bytecode.data && bytecode.data !== "0x");

  const metadata = useReadContracts({
    contracts: [
      { ...tokenContract, functionName: "name" },
      { ...tokenContract, functionName: "symbol" },
      { ...tokenContract, functionName: "decimals" },
      { ...tokenContract, functionName: "totalSupply" },
    ],
    allowFailure: false,
    query: { enabled: configured && hasCode, staleTime: 60_000 },
  });

  const [name, symbol, decimals, totalSupply] = metadata.data ?? [];

  let status: TokenContractStatus;
  if (!configured) status = "unconfigured";
  else if (bytecode.isError || metadata.isError) status = "rpc_error";
  else if (bytecode.isLoading) status = "loading";
  else if (!hasCode) status = "no_contract";
  else if (metadata.isLoading || !metadata.data) status = "loading";
  else if (name !== ORBYT_TOKEN.name || symbol !== ORBYT_TOKEN.symbol || decimals !== ORBYT_TOKEN.decimals)
    status = "mismatch";
  else status = "ready";

  return {
    status,
    isReady: status === "ready",
    address: ORBYT_TOKEN.address,
    name,
    symbol: symbol ?? ORBYT_TOKEN.symbol,
    decimals: decimals ?? ORBYT_TOKEN.decimals,
    totalSupply,
    refetch: () => {
      void bytecode.refetch();
      void metadata.refetch();
    },
  };
}

/** Live ORBT balance of the connected account (only once the contract is validated). */
export function useOrbtBalance() {
  const { address } = useConnection();
  const token = useOrbytTokenContract();

  const balance = useReadContract({
    ...tokenContract,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: token.isReady && Boolean(address) },
  });

  const value = balance.data;
  return {
    tokenStatus: token.status,
    value,
    formatted: value !== undefined ? formatTokenAmount(value, token.decimals, 4) : undefined,
    symbol: token.symbol,
    decimals: token.decimals,
    isZero: value === BigInt(0),
    isLoading: token.status === "loading" || balance.isLoading,
    isFetching: balance.isFetching,
    isError: token.status === "rpc_error" || balance.isError,
    refetch: balance.refetch,
  };
}

export const TOKEN_STATUS_MESSAGE: Record<Exclude<TokenContractStatus, "ready" | "loading">, string> = {
  unconfigured: "The ORBT token isn't available yet.",
  no_contract: "The configured ORBT address has no contract on Avalanche Fuji.",
  mismatch: "The configured contract doesn't match the ORBT token.",
  rpc_error: "Couldn't reach Avalanche Fuji to load ORBT. Try again shortly.",
};
