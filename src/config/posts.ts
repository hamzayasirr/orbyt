import { AVALANCHE_FUJI_CHAIN } from "@/config/chains";
import { parseAddressEnv, parseBlockEnv, parseHashEnv } from "@/config/env";
import { SOCIAL_REGISTRY } from "@/config/registry";
import { POST_REGISTRY_COMPILER, postRegistryAbi } from "@/lib/blockchain/abi/postRegistry";

/**
 * Single source of truth for the PostRegistry contract on Avalanche Fuji.
 * `address` is null until configured, in which case publishing is disabled
 * before any upload starts (no fallback storage, no fake posts).
 *
 * Post IDs are scoped to this registry on this network. If more registries
 * are ever supported, post links must also carry a registry/network id.
 */
export const POST_REGISTRY = {
  contractName: "PostRegistry",
  chainId: AVALANCHE_FUJI_CHAIN.id as 43113,
  networkName: AVALANCHE_FUJI_CHAIN.name,
  address: parseAddressEnv(process.env.NEXT_PUBLIC_POST_REGISTRY_ADDRESS),
  deployTxHash: parseHashEnv(process.env.NEXT_PUBLIC_POST_REGISTRY_DEPLOY_TX),
  deployBlock: parseBlockEnv(process.env.NEXT_PUBLIC_POST_REGISTRY_DEPLOY_BLOCK),
  /** The SocialRegistry this PostRegistry must be linked to (validated on-chain). */
  expectedSocialRegistry: SOCIAL_REGISTRY.address,
  abi: postRegistryAbi,
  compiler: POST_REGISTRY_COMPILER,
  /** Contract constants the frontend relies on (checked against the chain). */
  firstPostId: BigInt(1),
  maxPageSize: BigInt(50),
} as const;

/** Content rules shared by the composer, the server routes and the reader. */
export const POST_LIMITS = {
  /** Max post text length, counted in Unicode code points (an emoji = 1). */
  maxTextLength: 2000,
  maxImages: 4,
  maxAltLength: 500,
  /** Max dimension (px) of a published post image's longest side. */
  maxImageDimension: 2048,
  /** Posts per page on profiles. */
  pageSize: 10,
  /** Visible lines before "Show more" in cards (full text on the post page). */
  collapsedTextChars: 420,
} as const;

/** Public URL path of a post. */
export function getPostPath(postId: bigint | number | string): string {
  return `/post/${postId.toString()}`;
}

/** Absolute post URL using the deployed origin (NEXT_PUBLIC_APP_URL) or the current origin. */
export function getPostUrl(postId: bigint | number | string, fallbackOrigin?: string): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  const origin = configured || fallbackOrigin || (typeof window !== "undefined" ? window.location.origin : "");
  return `${origin}${getPostPath(postId)}`;
}

/** Parses a route segment into a valid post ID (positive integer, no leading zeros). */
export function parsePostId(raw: string | undefined): bigint | null {
  if (!raw || !/^[1-9]\d{0,30}$/.test(raw)) return null;
  return BigInt(raw);
}
