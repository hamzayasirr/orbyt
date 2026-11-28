import { AVALANCHE_FUJI_CHAIN } from "@/config/chains";
import { parseAddressEnv, parseBlockEnv, parseHashEnv } from "@/config/env";
import { SOCIAL_REGISTRY_COMPILER, socialRegistryAbi } from "@/lib/blockchain/abi/socialRegistry";

/**
 * Single source of truth for the SocialRegistry contract on Avalanche Fuji.
 * Independent of the ORBT token. `address` is null until configured, in which
 * case profile registration/lookups are disabled (no fallback storage).
 */
export const SOCIAL_REGISTRY = {
  contractName: "SocialRegistry",
  chainId: AVALANCHE_FUJI_CHAIN.id as 43113,
  networkName: AVALANCHE_FUJI_CHAIN.name,
  address: parseAddressEnv(process.env.NEXT_PUBLIC_SOCIAL_REGISTRY_ADDRESS),
  deployTxHash: parseHashEnv(process.env.NEXT_PUBLIC_SOCIAL_REGISTRY_DEPLOY_TX),
  deployBlock: parseBlockEnv(process.env.NEXT_PUBLIC_SOCIAL_REGISTRY_DEPLOY_BLOCK),
  abi: socialRegistryAbi,
  compiler: SOCIAL_REGISTRY_COMPILER,
} as const;
