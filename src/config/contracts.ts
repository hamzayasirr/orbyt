import { AVALANCHE_FUJI_CHAIN } from "@/config/chains";
import type { HexAddress } from "@/config/env";
import { BOUNTY_ESCROW } from "@/config/bounties";
import { SOCIAL_INTERACTIONS } from "@/config/interactions";
import { POST_REGISTRY } from "@/config/posts";
import { SOCIAL_REGISTRY } from "@/config/registry";
import { ORBYT_TOKEN } from "@/config/token";

export type { HexAddress } from "@/config/env";

export type ContractKey = "socialRegistry" | "postRegistry" | "orbytToken" | "bountyEscrow" | "socialInteractions";

export interface ContractRegistryEntry {
  readonly key: ContractKey;
  readonly contractName: string;
  readonly chainId: number;
  readonly address: HexAddress | null;
  readonly status: "unconfigured" | "deployed";
  readonly purpose: string;
}


/**
 * Overview of all ORBYT contracts. Per-contract details (ABI, deploy tx/block)
 * live in `src/config/token.ts`, `src/config/registry.ts` and `src/config/posts.ts`.
 * "deployed" here only means an address is configured; hooks validate it on-chain.
 */
export const CONTRACT_REGISTRY: Record<ContractKey, ContractRegistryEntry> = {
  socialRegistry: {
    key: "socialRegistry",
    contractName: "SocialRegistry.sol",
    chainId: AVALANCHE_FUJI_CHAIN.id,
    address: SOCIAL_REGISTRY.address,
    status: SOCIAL_REGISTRY.address ? "deployed" : "unconfigured",
    purpose: "Usernames, wallet-owned profiles and profile metadata URIs.",
  },
  postRegistry: {
    key: "postRegistry",
    contractName: "PostRegistry.sol",
    chainId: AVALANCHE_FUJI_CHAIN.id,
    address: POST_REGISTRY.address,
    status: POST_REGISTRY.address ? "deployed" : "unconfigured",
    purpose: "Post IDs, authorship, timestamps and IPFS content references.",
  },
  orbytToken: {
    key: "orbytToken",
    contractName: "ORBYTToken.sol",
    chainId: AVALANCHE_FUJI_CHAIN.id,
    address: ORBYT_TOKEN.address,
    status: ORBYT_TOKEN.address ? "deployed" : "unconfigured",
    purpose: "Fixed-supply ORBT ERC-20 testnet token (see src/config/token.ts).",
  },
  bountyEscrow: {
    key: "bountyEscrow",
    contractName: "BountyEscrow.sol",
    chainId: AVALANCHE_FUJI_CHAIN.id,
    address: BOUNTY_ESCROW.address,
    status: BOUNTY_ESCROW.address ? "deployed" : "unconfigured",
    purpose: "Escrow locking, winner settlement, and expiration refund enforcement.",
  },
  socialInteractions: {
    key: "socialInteractions",
    contractName: "SocialInteractions.sol",
    chainId: AVALANCHE_FUJI_CHAIN.id,
    address: SOCIAL_INTERACTIONS.address,
    status: SOCIAL_INTERACTIONS.address ? "deployed" : "unconfigured",
    purpose: "Likes, comments and threaded replies for posts and bounties.",
  },
} as const;
