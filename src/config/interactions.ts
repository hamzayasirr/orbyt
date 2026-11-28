import { AVALANCHE_FUJI_CHAIN } from "@/config/chains";
import { BOUNTY_ESCROW } from "@/config/bounties";
import { parseAddressEnv, parseBlockEnv, parseHashEnv } from "@/config/env";
import { POST_REGISTRY } from "@/config/posts";
import { SOCIAL_REGISTRY } from "@/config/registry";
import { SOCIAL_INTERACTIONS_COMPILER, socialInteractionsAbi } from "@/lib/blockchain/abi/socialInteractions";

/**
 * SocialInteractions (likes, comments, replies) on Avalanche Fuji. `address`
 * is null until configured; posts and bounties stay fully viewable and the
 * interaction controls are disabled.
 */
export const SOCIAL_INTERACTIONS = {
  contractName: "SocialInteractions",
  chainId: AVALANCHE_FUJI_CHAIN.id as 43113,
  address: parseAddressEnv(process.env.NEXT_PUBLIC_SOCIAL_INTERACTIONS_ADDRESS),
  deployTxHash: parseHashEnv(process.env.NEXT_PUBLIC_SOCIAL_INTERACTIONS_DEPLOY_TX),
  deployBlock: parseBlockEnv(process.env.NEXT_PUBLIC_SOCIAL_INTERACTIONS_DEPLOY_BLOCK),
  expected: {
    socialRegistry: SOCIAL_REGISTRY.address,
    postRegistry: POST_REGISTRY.address,
    bountyEscrow: BOUNTY_ESCROW.address,
  },
  abi: socialInteractionsAbi,
  compiler: SOCIAL_INTERACTIONS_COMPILER,
} as const;

/** Mirrors `SocialInteractions.ContentType` (enum order matters). */
export const CONTENT_TYPE = { post: 0, bounty: 1, comment: 2 } as const;
export type ContentTypeId = (typeof CONTENT_TYPE)[keyof typeof CONTENT_TYPE];

export const COMMENT_LIMITS = {
  maxTextLength: 1000,
  pageSize: 20,
  repliesPageSize: 10,
} as const;
