import { AVALANCHE_FUJI_CHAIN } from "@/config/chains";
import { parseAddressEnv, parseBlockEnv, parseHashEnv } from "@/config/env";
import { SOCIAL_REGISTRY } from "@/config/registry";
import { ORBYT_TOKEN } from "@/config/token";
import { BOUNTY_ESCROW_COMPILER, bountyEscrowAbi } from "@/lib/blockchain/abi/bountyEscrow";

/**
 * Single source of truth for the BountyEscrow contract on Avalanche Fuji.
 * `address` is null until configured; bounty writes and uploads are then
 * disabled (no simulated escrow).
 */
export const BOUNTY_ESCROW = {
  contractName: "BountyEscrow",
  chainId: AVALANCHE_FUJI_CHAIN.id as 43113,
  address: parseAddressEnv(process.env.NEXT_PUBLIC_BOUNTY_ESCROW_ADDRESS),
  deployTxHash: parseHashEnv(process.env.NEXT_PUBLIC_BOUNTY_ESCROW_DEPLOY_TX),
  deployBlock: parseBlockEnv(process.env.NEXT_PUBLIC_BOUNTY_ESCROW_DEPLOY_BLOCK),
  /** Dependencies the deployed escrow must be linked to (validated on-chain). */
  expectedToken: ORBYT_TOKEN.address,
  expectedSocialRegistry: SOCIAL_REGISTRY.address,
  abi: bountyEscrowAbi,
  compiler: BOUNTY_ESCROW_COMPILER,
  /** Contract rule: settlement deadline = submission deadline + 48 h. */
  reviewPeriodSeconds: 48 * 60 * 60,
  maxPageSize: BigInt(50),
} as const;

/** Bounty categories (display + metadata). Keep "Other" last as the fallback. */
export const BOUNTY_CATEGORIES = ["Development", "Design", "Writing", "Research", "Marketing", "Education", "Other"] as const;
export type BountyCategory = (typeof BOUNTY_CATEGORIES)[number];

export function toBountyCategory(value: string | undefined): BountyCategory {
  return (BOUNTY_CATEGORIES as readonly string[]).includes(value ?? "") ? (value as BountyCategory) : "Other";
}

export const BOUNTY_LIMITS = {
  maxTitleLength: 100,
  maxDescriptionLength: 3000,
  maxSubmissionTextLength: 3000,
  maxImages: 4,
  maxLinks: 5,
  maxLinkLength: 500,
  /** UI minimum submission window (the contract only requires "in the future"). */
  minWindowSeconds: 60 * 60,
  /** UI maximum submission window (the contract allows up to 365 days). */
  maxWindowSeconds: 90 * 24 * 60 * 60,
  pageSize: 12,
  submissionsPageSize: 20,
} as const;

export function getBountyPath(bountyId: bigint | number | string): string {
  return `/bounties/${bountyId.toString()}`;
}

export function getBountyUrl(bountyId: bigint | number | string): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  const origin = configured || (typeof window !== "undefined" ? window.location.origin : "");
  return `${origin}${getBountyPath(bountyId)}`;
}

export function parseBountyId(raw: string | undefined): bigint | null {
  if (!raw || !/^[1-9]\d{0,30}$/.test(raw)) return null;
  return BigInt(raw);
}
