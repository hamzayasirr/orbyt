import type { PostImageMedia } from "@/types/post";

/** Stored status in BountyEscrow (enum order matters). */
export type BountyStatus = "open" | "completed" | "refunded";

/** Display phase derived from status + deadlines + current time. */
export type BountyPhase = "accepting" | "under_review" | "refund_available" | "completed" | "refunded";

/** On-chain bounty record (authoritative for money, time and ownership). */
export interface OnChainBounty {
  id: bigint;
  creator: `0x${string}`;
  metadataURI: string;
  /** ORBT base units (18 decimals). */
  reward: bigint;
  createdAt: number;
  submissionDeadline: number;
  settlementDeadline: number;
  settledAt: number;
  status: BountyStatus;
  winningSubmissionId: bigint;
  submissionCount: number;
}

export interface OnChainSubmission {
  id: bigint;
  bountyId: bigint;
  submitter: `0x${string}`;
  metadataURI: string;
  submittedAt: number;
}

/** Bounty metadata v1 on IPFS (untrusted presentation data). */
export interface BountyMetadata {
  schemaVersion: 1;
  type: "bounty";
  title: string;
  description: string;
  category: string;
  media: PostImageMedia[];
}

/** Submission metadata v1 on IPFS. */
export interface SubmissionMetadata {
  schemaVersion: 1;
  type: "bounty-submission";
  text: string;
  media: PostImageMedia[];
  links: string[];
}
