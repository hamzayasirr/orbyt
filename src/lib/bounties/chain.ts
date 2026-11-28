import type { PublicClient } from "viem";
import { BOUNTY_ESCROW } from "@/config/bounties";
import { findEventTxByTimestamp } from "@/lib/blockchain/findEventTx";
import type { BountyPhase, BountyStatus, OnChainBounty, OnChainSubmission } from "@/types/bounty";

const STATUSES: BountyStatus[] = ["open", "completed", "refunded"];

type RawBounty = {
  id: bigint;
  creator: `0x${string}`;
  metadataURI: string;
  reward: bigint;
  createdAt: bigint | number;
  submissionDeadline: bigint | number;
  settlementDeadline: bigint | number;
  settledAt: bigint | number;
  status: number;
  winningSubmissionId: bigint;
  submissionCount: bigint;
};

type RawSubmission = { id: bigint; bountyId: bigint; submitter: `0x${string}`; metadataURI: string; submittedAt: bigint | number };

export function toOnChainBounty(raw: RawBounty): OnChainBounty {
  return {
    id: raw.id,
    creator: raw.creator,
    metadataURI: raw.metadataURI,
    reward: raw.reward,
    createdAt: Number(raw.createdAt),
    submissionDeadline: Number(raw.submissionDeadline),
    settlementDeadline: Number(raw.settlementDeadline),
    settledAt: Number(raw.settledAt),
    status: STATUSES[raw.status] ?? "open",
    winningSubmissionId: raw.winningSubmissionId,
    submissionCount: Number(raw.submissionCount),
  };
}

export function toOnChainSubmission(raw: RawSubmission): OnChainSubmission {
  return { id: raw.id, bountyId: raw.bountyId, submitter: raw.submitter, metadataURI: raw.metadataURI, submittedAt: Number(raw.submittedAt) };
}

/**
 * Display phase from stored status + deadlines (mirrors `bountyPhase` in the
 * contract). Informational only; the contract enforces every rule.
 */
export function deriveBountyPhase(bounty: Pick<OnChainBounty, "status" | "submissionDeadline" | "settlementDeadline">, now: number): BountyPhase {
  if (bounty.status === "completed") return "completed";
  if (bounty.status === "refunded") return "refunded";
  if (now <= bounty.submissionDeadline) return "accepting";
  if (now <= bounty.settlementDeadline) return "under_review";
  return "refund_available";
}

export const PHASE_LABEL: Record<BountyPhase, string> = {
  accepting: "Open",
  under_review: "Under review",
  refund_available: "Refund available",
  completed: "Completed",
  refunded: "Refunded",
};

/** Compact remaining time: "3d 4h", "5h 10m", "12m", "<1m". */
export function formatRemaining(seconds: number): string {
  if (seconds <= 0) return "0m";
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return m > 0 ? `${m}m` : "<1m";
}

/** Locates the real transaction of a bounty event (creation or settlement) with bounded RPC calls. */
export async function findBountyEventTx(
  client: Pick<PublicClient, "getBlock" | "getLogs">,
  bountyId: bigint,
  kind: "BountyCreated" | "WinnerSelected" | "BountyRefunded",
  timestamp: number
): Promise<`0x${string}` | null> {
  const escrow = BOUNTY_ESCROW.address;
  if (!escrow || !timestamp) return null;
  const event = BOUNTY_ESCROW.abi.find((item) => item.type === "event" && item.name === kind) as Extract<
    (typeof BOUNTY_ESCROW.abi)[number],
    { type: "event"; name: "BountyCreated" }
  >;
  return findEventTxByTimestamp(
    client,
    timestamp,
    (fromBlock, toBlock) => client.getLogs({ address: escrow, event, args: { bountyId }, fromBlock, toBlock }),
    { fromBlock: BOUNTY_ESCROW.deployBlock }
  );
}

const TX_PREFIX = "orbyt:bounty-tx:v1";

/** Remembers a real transaction hash for a bounty action (this browser only). */
export function rememberBountyTx(bountyId: bigint, kind: string, hash: string) {
  try {
    if (BOUNTY_ESCROW.address) window.localStorage.setItem(`${TX_PREFIX}:${BOUNTY_ESCROW.address.toLowerCase()}:${bountyId}:${kind}`, hash);
  } catch {
    /* ignore */
  }
}

export function recallBountyTx(bountyId: bigint, kind: string): `0x${string}` | null {
  try {
    if (!BOUNTY_ESCROW.address) return null;
    const value = window.localStorage.getItem(`${TX_PREFIX}:${BOUNTY_ESCROW.address.toLowerCase()}:${bountyId}:${kind}`);
    return value && /^0x[0-9a-fA-F]{64}$/.test(value) ? (value as `0x${string}`) : null;
  } catch {
    return null;
  }
}
