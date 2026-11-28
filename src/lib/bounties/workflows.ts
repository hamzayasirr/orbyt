import { parseEventLogs, type Log } from "viem";
import { BOUNTY_LIMITS } from "@/config/bounties";
import { bountyEscrowAbi } from "@/lib/blockchain/abi/bountyEscrow";
import { classifyWalletError } from "@/lib/blockchain/errors";
import {
  buildBountyMetadata,
  buildSubmissionMetadata,
  canonicalBountyJson,
  canonicalSubmissionJson,
  parseBountyMetadata,
  parseSubmissionMetadata,
} from "@/lib/bounties/metadata";
import type { ComposerAttachment, UploadedImage } from "@/lib/posts/publishWorkflow";
import type { OnChainBounty, OnChainSubmission } from "@/types/bounty";

/**
 * Bounty transaction workflows, independent of React (tested with mocks).
 * Storage and each blockchain step are separate stages. Uploads, the metadata
 * URI, a pending approval and a submitted transaction are cached, so retries
 * never re-upload, never approve twice and never re-send a transaction.
 */

export type BountyStage =
  | "preparing"
  | "authenticating"
  | "uploading_images"
  | "publishing_content"
  | "verifying_content"
  | "approving"
  | "approval_confirming"
  | "preparing_tx"
  | "awaiting_approval"
  | "submitted"
  | "confirming"
  | "done";

export type BountyErrorCode =
  | "invalid"
  | "not_connected"
  | "wrong_network"
  | "account_changed"
  | "no_profile"
  | "unavailable"
  | "auth_failed"
  | "auth_rejected"
  | "upload_failed"
  | "ipfs_unreachable"
  | "insufficient_orbt"
  | "insufficient_funds"
  | "approval_rejected"
  | "approval_failed"
  | "not_allowed"
  | "simulation_failed"
  | "rejected"
  | "reverted"
  | "unconfirmed"
  | "unknown";

export class BountyFlowError extends Error {
  constructor(public readonly code: BountyErrorCode, message: string) {
    super(message);
    this.name = "BountyFlowError";
  }
}

export interface BountyFlowCache {
  images: Map<string, UploadedImage>;
  metadata: { json: string; uri: string } | null;
  verifiedUri: string | null;
  /** An approval that was sent but not confirmed yet. */
  approval: { hash: `0x${string}`; amount: bigint } | null;
  /** A main transaction that was sent but not confirmed yet. */
  pending: { hash: `0x${string}`; key: string } | null;
}

export function createBountyFlowCache(): BountyFlowCache {
  return { images: new Map(), metadata: null, verifiedUri: null, approval: null, pending: null };
}

export interface StageInfo {
  index?: number;
  total?: number;
  progress?: number;
  hash?: `0x${string}`;
}

export type EscrowCall =
  | { functionName: "createBounty"; args: readonly [string, bigint, bigint] }
  | { functionName: "submitSolution"; args: readonly [bigint, string] }
  | { functionName: "selectWinner"; args: readonly [bigint, bigint] }
  | { functionName: "refundExpiredBounty"; args: readonly [bigint] };

export interface ReceiptLike {
  status: "success" | "reverted";
  blockNumber: bigint;
  logs: readonly Log[];
}

export interface BountyEnv {
  account: `0x${string}`;
  expectedChainId: number;
  escrow: `0x${string}`;
  getCurrent: () => { account?: string; chainId?: number };
  hasSession: () => Promise<boolean>;
  signIn: () => Promise<void>;
  uploadImage: (attachment: ComposerAttachment, onProgress: (fraction: number) => void) => Promise<UploadedImage>;
  uploadMetadata: (json: string) => Promise<string>;
  fetchMetadata: (uri: string) => Promise<unknown>;
  simulate: (call: EscrowCall) => Promise<void>;
  estimate: (call: EscrowCall) => Promise<{ gas: bigint; fee: bigint }>;
  getAvaxBalance: () => Promise<bigint>;
  submit: (call: EscrowCall, gas: bigint) => Promise<`0x${string}`>;
  waitForReceipt: (hash: `0x${string}`) => Promise<ReceiptLike>;
  readBounty: (bountyId: bigint, blockNumber?: bigint) => Promise<OnChainBounty>;
  onStage: (stage: BountyStage, info?: StageInfo) => void;
  sleep?: (ms: number) => Promise<void>;
  verifyAttempts?: number;
}

export interface CreateEnv extends BountyEnv {
  getOrbtBalance: () => Promise<bigint>;
  getAllowance: () => Promise<bigint>;
  /** Sends `approve(escrow, amount)` for exactly `amount`. */
  approve: (amount: bigint) => Promise<`0x${string}`>;
}

export interface SubmitEnv extends BountyEnv {
  readSubmission: (submissionId: bigint, blockNumber?: bigint) => Promise<OnChainSubmission>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function errorText(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;
  for (let i = 0; i < 6 && current && typeof current === "object"; i += 1) {
    const e = current as { shortMessage?: string; message?: string; data?: { errorName?: string }; cause?: unknown };
    parts.push(e.shortMessage ?? "", e.message ?? "", e.data?.errorName ?? "");
    current = e.cause;
  }
  return parts.join(" ");
}

const REVERT_MESSAGES: Array<[RegExp, BountyErrorCode, string]> = [
  [/ProfileRequired/, "no_profile", "This wallet needs an ORBYT profile first."],
  [/InvalidReward/, "invalid", "The reward must be greater than zero."],
  [/InvalidDeadline/, "invalid", "The submission deadline is no longer valid. Pick a later time."],
  [/InvalidMetadataURI/, "invalid", "The content reference was rejected. Please try again."],
  [/BountyNotOpen/, "not_allowed", "This bounty is no longer open."],
  [/SubmissionsClosed/, "not_allowed", "The submission deadline has passed."],
  [/CreatorCannotSubmit/, "not_allowed", "You can't submit to your own bounty."],
  [/AlreadySubmitted/, "not_allowed", "You've already submitted to this bounty."],
  [/NotBountyCreator/, "not_allowed", "Only the bounty creator can do this."],
  [/InvalidSubmission/, "not_allowed", "That submission doesn't belong to this bounty."],
  [/SettlementPeriodEnded/, "not_allowed", "The review window has ended. The reward can only be refunded now."],
  [/SettlementPeriodActive/, "not_allowed", "Refunds open after the review deadline."],
  [/ERC20InsufficientBalance/, "insufficient_orbt", "You don't have enough ORBT for this reward."],
  [/ERC20InsufficientAllowance/, "approval_failed", "The escrow isn't approved to lock this reward yet. Try again."],
  [/insufficient funds/i, "insufficient_funds", "You need a little test AVAX to pay the network fee."],
];

function mapRevert(error: unknown): BountyFlowError {
  const text = errorText(error);
  for (const [pattern, code, message] of REVERT_MESSAGES) {
    if (pattern.test(text)) return new BountyFlowError(code, message);
  }
  return new BountyFlowError("simulation_failed", "This transaction would fail right now. Please try again in a moment.");
}

function assertLive(env: BountyEnv) {
  const current = env.getCurrent();
  if (!current.account) throw new BountyFlowError("not_connected", "Connect your wallet to continue.");
  if (current.account.toLowerCase() !== env.account.toLowerCase()) {
    throw new BountyFlowError("account_changed", "Your wallet account changed. Review and try again.");
  }
  if (current.chainId !== env.expectedChainId) throw new BountyFlowError("wrong_network", "Switch your wallet to Avalanche Fuji to continue.");
}

async function ensureSession(env: BountyEnv) {
  if (await env.hasSession()) return;
  env.onStage("authenticating");
  try {
    await env.signIn();
  } catch (error) {
    if (error instanceof BountyFlowError) throw error;
    if (classifyWalletError(error) === "rejected") throw new BountyFlowError("auth_rejected", "You declined the sign-in request. Nothing was sent.");
    throw new BountyFlowError("auth_failed", "We couldn't verify your wallet. Please try again.");
  }
  assertLive(env);
}

/** Uploads new images + canonical metadata (cached) and verifies read-back. */
async function publishContent(
  env: BountyEnv,
  cache: BountyFlowCache,
  attachments: ComposerAttachment[],
  build: (images: UploadedImage[]) => { ok: true; json: string } | { ok: false; error: string },
  canonicalOf: (doc: unknown) => string | null
): Promise<string> {
  await ensureSession(env);
  const uploaded: UploadedImage[] = [];
  for (let index = 0; index < attachments.length; index += 1) {
    const attachment = attachments[index];
    const cached = cache.images.get(attachment.id);
    if (cached) {
      uploaded.push(cached);
      continue;
    }
    env.onStage("uploading_images", { index, total: attachments.length });
    const result = await env.uploadImage(attachment, (progress) => env.onStage("uploading_images", { index, total: attachments.length, progress }));
    cache.images.set(attachment.id, result);
    uploaded.push(result);
  }
  const built = build(uploaded);
  if (!built.ok) throw new BountyFlowError("invalid", built.error);

  let uri = cache.metadata?.json === built.json ? cache.metadata.uri : null;
  if (!uri) {
    env.onStage("publishing_content");
    uri = await env.uploadMetadata(built.json);
    cache.metadata = { json: built.json, uri };
    cache.verifiedUri = null;
  }
  if (cache.verifiedUri !== uri) {
    env.onStage("verifying_content");
    const sleep = env.sleep ?? defaultSleep;
    let verified = false;
    for (let attempt = 0; attempt < (env.verifyAttempts ?? 4) && !verified; attempt += 1) {
      if (attempt > 0) await sleep(1500 * attempt);
      try {
        const canonical = canonicalOf(await env.fetchMetadata(uri));
        if (canonical === built.json) verified = true;
        else if (canonical === null) break;
      } catch {
        /* gateway not ready yet */
      }
    }
    if (!verified) {
      throw new BountyFlowError(
        "ipfs_unreachable",
        "Your content was uploaded but isn't reachable on IPFS yet. Wait a moment and try again. Nothing will be uploaded twice."
      );
    }
    cache.verifiedUri = uri;
  }
  return uri;
}

/** Simulate → fee check → wallet → remember hash. */
async function sendEscrowCall(env: BountyEnv, cache: BountyFlowCache, call: EscrowCall, key: string): Promise<`0x${string}`> {
  assertLive(env);
  env.onStage("preparing_tx");
  try {
    await env.simulate(call);
  } catch (error) {
    throw mapRevert(error);
  }
  let estimate: { gas: bigint; fee: bigint };
  let avax: bigint;
  try {
    [estimate, avax] = await Promise.all([env.estimate(call), env.getAvaxBalance()]);
  } catch (error) {
    throw mapRevert(error);
  }
  if (avax < estimate.fee) throw new BountyFlowError("insufficient_funds", "You need a little test AVAX to pay the network fee.");

  assertLive(env);
  env.onStage("awaiting_approval");
  let hash: `0x${string}`;
  try {
    hash = await env.submit(call, estimate.gas);
  } catch (error) {
    if (classifyWalletError(error) === "rejected") throw new BountyFlowError("rejected", "You declined the transaction. Nothing changed on-chain.");
    throw mapRevert(error);
  }
  cache.pending = { hash, key };
  env.onStage("submitted", { hash });
  return hash;
}

async function awaitReceipt(env: BountyEnv, cache: BountyFlowCache, hash: `0x${string}`): Promise<ReceiptLike> {
  env.onStage("confirming", { hash });
  let receipt: ReceiptLike;
  try {
    receipt = await env.waitForReceipt(hash);
  } catch {
    throw new BountyFlowError("unconfirmed", "Your transaction was sent, but we couldn't confirm it yet. Check again in a moment. Don't send it twice.");
  }
  if (receipt.status !== "success") {
    cache.pending = null;
    throw new BountyFlowError("reverted", "The transaction failed on Avalanche Fuji. Nothing changed.");
  }
  return receipt;
}

function eventsFrom(logs: readonly Log[], escrow: `0x${string}`) {
  return parseEventLogs({
    abi: bountyEscrowAbi,
    logs: logs.filter((log) => log.address?.toLowerCase() === escrow.toLowerCase()) as Log[],
    strict: true,
  });
}

/** Decodes BountyCreated for this creator + URI from the configured escrow only. */
export function extractCreatedBountyId(logs: readonly Log[], escrow: `0x${string}`, creator: `0x${string}`, uri: string): bigint | null {
  const hit = eventsFrom(logs, escrow).find(
    (event) => event.eventName === "BountyCreated" && event.args.creator.toLowerCase() === creator.toLowerCase() && event.args.metadataURI === uri
  );
  return hit && hit.eventName === "BountyCreated" ? hit.args.bountyId : null;
}

export function extractSubmissionId(logs: readonly Log[], escrow: `0x${string}`, bountyId: bigint, submitter: `0x${string}`): bigint | null {
  const hit = eventsFrom(logs, escrow).find(
    (event) => event.eventName === "SolutionSubmitted" && event.args.bountyId === bountyId && event.args.submitter.toLowerCase() === submitter.toLowerCase()
  );
  return hit && hit.eventName === "SolutionSubmitted" ? hit.args.submissionId : null;
}

// ------------------------------------------------------------------ create

export interface CreateBountyInput {
  title: string;
  description: string;
  category: string;
  attachments: ComposerAttachment[];
  /** ORBT base units. */
  reward: bigint;
  /** Unix seconds. */
  submissionDeadline: number;
  /** Unix seconds (for validation). */
  now: number;
}

export interface CreateBountyResult {
  bountyId: bigint;
  hash: `0x${string}`;
  bounty: OnChainBounty;
}

export function validateBountyTiming(deadline: number, now: number): string | null {
  if (!Number.isFinite(deadline) || deadline <= 0) return "Choose a submission deadline.";
  if (deadline < now + BOUNTY_LIMITS.minWindowSeconds) return "The deadline must be at least 1 hour from now.";
  if (deadline > now + BOUNTY_LIMITS.maxWindowSeconds) return "The deadline can be at most 90 days from now.";
  return null;
}

export async function createBountyFlow(input: CreateBountyInput, env: CreateEnv, cache: BountyFlowCache): Promise<CreateBountyResult> {
  const key = `create:${input.reward}:${input.submissionDeadline}`;
  if (cache.pending) return confirmCreate(env, cache, input.reward);

  env.onStage("preparing");
  if (input.reward <= BigInt(0)) throw new BountyFlowError("invalid", "The reward must be greater than zero.");
  const timing = validateBountyTiming(input.submissionDeadline, input.now);
  if (timing) throw new BountyFlowError("invalid", timing);
  const draft = buildBountyMetadata({ title: input.title, description: input.description, category: input.category, media: [] });
  if (!draft.ok) throw new BountyFlowError("invalid", draft.error);
  if (input.attachments.length > BOUNTY_LIMITS.maxImages) throw new BountyFlowError("invalid", `Up to ${BOUNTY_LIMITS.maxImages} images.`);
  assertLive(env);
  if ((await env.getOrbtBalance()) < input.reward) throw new BountyFlowError("insufficient_orbt", "You don't have enough ORBT for this reward.");

  const uri = await publishContent(
    env,
    cache,
    input.attachments,
    (images) => {
      const built = buildBountyMetadata({
        title: input.title,
        description: input.description,
        category: input.category,
        media: images.map((image, index) => ({ ...image, alt: input.attachments[index].alt })),
      });
      return built.ok ? { ok: true, json: canonicalBountyJson(built.metadata) } : built;
    },
    (doc) => {
      const parsed = parseBountyMetadata(doc);
      return parsed.status === "ok" ? canonicalBountyJson(parsed.value) : null;
    }
  );

  // Token approval (exact amount only), clearly separate from creation.
  assertLive(env);
  let allowance = await env.getAllowance();
  if (allowance < input.reward) {
    if (!cache.approval || cache.approval.amount < input.reward) {
      env.onStage("approving");
      let hash: `0x${string}`;
      try {
        hash = await env.approve(input.reward);
      } catch (error) {
        if (classifyWalletError(error) === "rejected") {
          throw new BountyFlowError("approval_rejected", "You declined the ORBT approval. No bounty was created and no tokens moved.");
        }
        throw new BountyFlowError("approval_failed", "The ORBT approval couldn't be sent. No bounty was created.");
      }
      cache.approval = { hash, amount: input.reward };
    }
    env.onStage("approval_confirming", { hash: cache.approval.hash });
    let receipt: ReceiptLike;
    try {
      receipt = await env.waitForReceipt(cache.approval.hash);
    } catch {
      throw new BountyFlowError("unconfirmed", "The ORBT approval was sent but isn't confirmed yet. Try again in a moment; it won't be sent twice.");
    }
    if (receipt.status !== "success") {
      cache.approval = null;
      throw new BountyFlowError("approval_failed", "The ORBT approval failed. No bounty was created.");
    }
    allowance = await env.getAllowance();
    cache.approval = null;
    if (allowance < input.reward) throw new BountyFlowError("approval_failed", "The approved amount is lower than the reward. Please try again.");
  }

  const call: EscrowCall = { functionName: "createBounty", args: [uri, input.reward, BigInt(input.submissionDeadline)] };
  await sendEscrowCall(env, cache, call, key);
  return confirmCreate(env, cache, input.reward);
}

async function confirmCreate(env: CreateEnv, cache: BountyFlowCache, reward: bigint): Promise<CreateBountyResult> {
  const pending = cache.pending!;
  const uri = cache.metadata?.uri ?? "";
  const receipt = await awaitReceipt(env, cache, pending.hash);
  const bountyId = extractCreatedBountyId(receipt.logs, env.escrow, env.account, uri);
  if (bountyId === null) {
    cache.pending = null;
    throw new BountyFlowError("reverted", "The transaction didn't create a bounty. No reward was locked.");
  }
  let bounty: OnChainBounty;
  try {
    bounty = await env.readBounty(bountyId, receipt.blockNumber);
  } catch {
    throw new BountyFlowError("unconfirmed", "Your bounty was created, but we couldn't load it yet. Check again in a moment.");
  }
  if (bounty.creator.toLowerCase() !== env.account.toLowerCase() || bounty.reward !== reward || bounty.metadataURI !== uri || bounty.status !== "open") {
    cache.pending = null;
    throw new BountyFlowError("unknown", "The created bounty didn't match what you sent. Please contact support.");
  }
  Object.assign(cache, createBountyFlowCache());
  env.onStage("done", { hash: pending.hash });
  return { bountyId, hash: pending.hash, bounty };
}

// ------------------------------------------------------------------ submit

const EMPTY_SUBMISSION = "Add text, an image or a link.";

export interface SubmitSolutionInput {
  bountyId: bigint;
  text: string;
  links: string[];
  attachments: ComposerAttachment[];
}

export async function submitSolutionFlow(
  input: SubmitSolutionInput,
  env: SubmitEnv,
  cache: BountyFlowCache
): Promise<{ submissionId: bigint; hash: `0x${string}`; submission: OnChainSubmission }> {
  if (!cache.pending) {
    env.onStage("preparing");
    const draft = buildSubmissionMetadata({ text: input.text, links: input.links, media: [] });
    const imagesOnly = !draft.ok && input.attachments.length > 0 && draft.error === EMPTY_SUBMISSION;
    if (!draft.ok && !imagesOnly) throw new BountyFlowError("invalid", draft.error);
    if (input.attachments.length > BOUNTY_LIMITS.maxImages) throw new BountyFlowError("invalid", `Up to ${BOUNTY_LIMITS.maxImages} images.`);
    assertLive(env);
    const uri = await publishContent(
      env,
      cache,
      input.attachments,
      (images) => {
        const built = buildSubmissionMetadata({
          text: input.text,
          links: input.links,
          media: images.map((image, index) => ({ ...image, alt: input.attachments[index].alt })),
        });
        return built.ok ? { ok: true, json: canonicalSubmissionJson(built.metadata) } : built;
      },
      (doc) => {
        const parsed = parseSubmissionMetadata(doc);
        return parsed.status === "ok" ? canonicalSubmissionJson(parsed.value) : null;
      }
    );
    await sendEscrowCall(env, cache, { functionName: "submitSolution", args: [input.bountyId, uri] }, `submit:${input.bountyId}`);
  }

  const pending = cache.pending!;
  const uri = cache.metadata?.uri ?? "";
  const receipt = await awaitReceipt(env, cache, pending.hash);
  const submissionId = extractSubmissionId(receipt.logs, env.escrow, input.bountyId, env.account);
  if (submissionId === null) {
    cache.pending = null;
    throw new BountyFlowError("reverted", "The transaction didn't record a submission.");
  }
  let submission: OnChainSubmission;
  try {
    submission = await env.readSubmission(submissionId, receipt.blockNumber);
  } catch {
    throw new BountyFlowError("unconfirmed", "Your submission was recorded, but we couldn't load it yet. Check again in a moment.");
  }
  if (submission.submitter.toLowerCase() !== env.account.toLowerCase() || submission.bountyId !== input.bountyId || submission.metadataURI !== uri) {
    cache.pending = null;
    throw new BountyFlowError("unknown", "The recorded submission didn't match what you sent.");
  }
  Object.assign(cache, createBountyFlowCache());
  env.onStage("done", { hash: pending.hash });
  return { submissionId, hash: pending.hash, submission };
}

// ------------------------------------------------------------------ settle

export type SettleInput = { action: "select"; bountyId: bigint; submissionId: bigint } | { action: "refund"; bountyId: bigint };

/** Winner selection (atomic payout) or expired refund, verified by reading the bounty back. */
export async function settleBountyFlow(input: SettleInput, env: BountyEnv, cache: BountyFlowCache): Promise<{ hash: `0x${string}`; bounty: OnChainBounty }> {
  if (!cache.pending) {
    env.onStage("preparing");
    const call: EscrowCall =
      input.action === "select"
        ? { functionName: "selectWinner", args: [input.bountyId, input.submissionId] }
        : { functionName: "refundExpiredBounty", args: [input.bountyId] };
    await sendEscrowCall(env, cache, call, `${input.action}:${input.bountyId}`);
  }
  const pending = cache.pending!;
  const receipt = await awaitReceipt(env, cache, pending.hash);
  const events = eventsFrom(receipt.logs, env.escrow);
  const matched = events.some((event) =>
    input.action === "select"
      ? event.eventName === "WinnerSelected" && event.args.bountyId === input.bountyId && event.args.submissionId === input.submissionId
      : event.eventName === "BountyRefunded" && event.args.bountyId === input.bountyId
  );
  if (!matched) {
    cache.pending = null;
    throw new BountyFlowError("reverted", "The transaction didn't settle this bounty.");
  }
  let bounty: OnChainBounty;
  try {
    bounty = await env.readBounty(input.bountyId, receipt.blockNumber);
  } catch {
    throw new BountyFlowError("unconfirmed", "The bounty was settled, but we couldn't load it yet. Refresh in a moment.");
  }
  const ok =
    input.action === "select" ? bounty.status === "completed" && bounty.winningSubmissionId === input.submissionId : bounty.status === "refunded";
  if (!ok) {
    cache.pending = null;
    throw new BountyFlowError("unknown", "The bounty state didn't match the settlement.");
  }
  Object.assign(cache, createBountyFlowCache());
  env.onStage("done", { hash: pending.hash });
  return { hash: pending.hash, bounty };
}
