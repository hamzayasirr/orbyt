import { parseEventLogs, type Log } from "viem";
import { socialInteractionsAbi } from "@/lib/blockchain/abi/socialInteractions";
import { classifyWalletError } from "@/lib/blockchain/errors";
import { BountyFlowError as FlowError, type BountyStage as FlowStage, type ReceiptLike, type StageInfo } from "@/lib/bounties/workflows";
import { buildCommentMetadata, canonicalCommentJson, parseCommentMetadata } from "@/lib/interactions/metadata";

/**
 * Like / comment / hide workflows for SocialInteractions (React-free, tested
 * with mocks). Same guarantees as posts and bounties: success only after a
 * confirmed receipt + read-back, real hashes kept, nothing sent twice, and an
 * uploaded comment is reused when retrying the same text.
 */
export { FlowError };
export type { FlowStage };

export type IxCall =
  | { functionName: "likeContent" | "unlikeContent"; args: readonly [number, bigint] }
  | { functionName: "createComment"; args: readonly [number, bigint, string, bigint] }
  | { functionName: "hideComment"; args: readonly [bigint] };

export interface OnChainComment {
  id: bigint;
  contentType: number;
  contentId: bigint;
  author: `0x${string}`;
  metadataURI: string;
  createdAt: number;
  hidden: boolean;
  threadRootId: bigint;
  replyToCommentId: bigint;
  likeCount: number;
  replyCount: number;
  totalReplies: number;
}

export interface IxCache {
  metadata: { json: string; uri: string } | null;
  verifiedUri: string | null;
  pending: { hash: `0x${string}`; key: string } | null;
}

export function createIxCache(): IxCache {
  return { metadata: null, verifiedUri: null, pending: null };
}

export interface IxEnv {
  account: `0x${string}`;
  expectedChainId: number;
  contract: `0x${string}`;
  getCurrent: () => { account?: string; chainId?: number };
  hasSession: () => Promise<boolean>;
  signIn: () => Promise<void>;
  uploadMetadata: (json: string) => Promise<string>;
  fetchMetadata: (uri: string) => Promise<unknown>;
  simulate: (call: IxCall) => Promise<void>;
  estimate: (call: IxCall) => Promise<{ gas: bigint; fee: bigint }>;
  getAvaxBalance: () => Promise<bigint>;
  submit: (call: IxCall, gas: bigint) => Promise<`0x${string}`>;
  waitForReceipt: (hash: `0x${string}`) => Promise<ReceiptLike>;
  readLiked: (contentType: number, contentId: bigint, blockNumber: bigint) => Promise<boolean>;
  readComment: (commentId: bigint, blockNumber?: bigint) => Promise<OnChainComment>;
  onStage: (stage: FlowStage, info?: StageInfo) => void;
  sleep?: (ms: number) => Promise<void>;
  verifyAttempts?: number;
}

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

const REVERTS: Array<[RegExp, ConstructorParameters<typeof FlowError>[0], string]> = [
  [/ProfileRequired/, "no_profile", "Create your ORBYT profile to join in."],
  [/InvalidContent/, "not_allowed", "This content isn't available for interactions anymore."],
  [/AlreadyLiked/, "not_allowed", "You've already liked this."],
  [/NotLiked/, "not_allowed", "You haven't liked this."],
  [/InvalidParentComment/, "not_allowed", "You can't reply to that comment anymore."],
  [/NotCommentAuthor/, "not_allowed", "You can only remove your own comments."],
  [/CommentAlreadyHidden/, "not_allowed", "This comment was already removed."],
  [/CommentNotFound/, "not_allowed", "That comment doesn't exist."],
  [/InvalidMetadataURI/, "invalid", "The comment reference was rejected. Please try again."],
  [/insufficient funds/i, "insufficient_funds", "You need a little test AVAX to pay the network fee."],
];

function mapRevert(error: unknown): FlowError {
  const text = errorText(error);
  for (const [pattern, code, message] of REVERTS) if (pattern.test(text)) return new FlowError(code, message);
  return new FlowError("simulation_failed", "This would fail right now. Please try again in a moment.");
}

function assertLive(env: IxEnv) {
  const current = env.getCurrent();
  if (!current.account) throw new FlowError("not_connected", "Connect your wallet to continue.");
  if (current.account.toLowerCase() !== env.account.toLowerCase()) throw new FlowError("account_changed", "Your wallet account changed. Try again.");
  if (current.chainId !== env.expectedChainId) throw new FlowError("wrong_network", "Switch your wallet to Avalanche Fuji to continue.");
}

async function send(env: IxEnv, cache: IxCache, call: IxCall, key: string): Promise<void> {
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
  if (avax < estimate.fee) throw new FlowError("insufficient_funds", "You need a little test AVAX to pay the network fee.");
  assertLive(env);
  env.onStage("awaiting_approval");
  let hash: `0x${string}`;
  try {
    hash = await env.submit(call, estimate.gas);
  } catch (error) {
    if (classifyWalletError(error) === "rejected") throw new FlowError("rejected", "You declined the transaction. Nothing changed.");
    throw mapRevert(error);
  }
  cache.pending = { hash, key };
  env.onStage("submitted", { hash });
}

async function receipt(env: IxEnv, cache: IxCache): Promise<ReceiptLike> {
  const hash = cache.pending!.hash;
  env.onStage("confirming", { hash });
  let result: ReceiptLike;
  try {
    result = await env.waitForReceipt(hash);
  } catch {
    throw new FlowError("unconfirmed", "Sent, but not confirmed yet. Check again in a moment. It won't be sent twice.");
  }
  if (result.status !== "success") {
    cache.pending = null;
    throw new FlowError("reverted", "The transaction failed. Nothing changed.");
  }
  return result;
}

/** Like or unlike, verified by reading `hasLiked` at the receipt block. */
export async function likeFlow(
  input: { contentType: number; contentId: bigint; like: boolean },
  env: IxEnv,
  cache: IxCache
): Promise<{ hash: `0x${string}` }> {
  const key = `${input.like ? "like" : "unlike"}:${input.contentType}:${input.contentId}`;
  if (cache.pending && cache.pending.key !== key) throw new FlowError("unconfirmed", "Another action is still confirming. Try again in a moment.");
  if (!cache.pending) {
    await send(env, cache, { functionName: input.like ? "likeContent" : "unlikeContent", args: [input.contentType, input.contentId] }, key);
  }
  const hash = cache.pending!.hash;
  const result = await receipt(env, cache);
  let liked: boolean;
  try {
    liked = await env.readLiked(input.contentType, input.contentId, result.blockNumber);
  } catch {
    throw new FlowError("unconfirmed", "Confirmed, but we couldn't refresh it yet. Check again in a moment.");
  }
  cache.pending = null;
  if (liked !== input.like) throw new FlowError("unknown", "The like state didn't match. Refresh to check.");
  env.onStage("done", { hash });
  return { hash };
}

export function extractCommentId(logs: readonly Log[], contract: `0x${string}`, author: `0x${string}`, uri: string): bigint | null {
  const events = parseEventLogs({
    abi: socialInteractionsAbi,
    eventName: "CommentCreated",
    logs: logs.filter((log) => log.address?.toLowerCase() === contract.toLowerCase()) as Log[],
    strict: true,
  });
  const hit = events.find((event) => event.args.author.toLowerCase() === author.toLowerCase() && event.args.metadataURI === uri);
  return hit ? hit.args.commentId : null;
}

/** Comment or reply: upload text (cached) → verify on IPFS → createComment → verify the record. */
export async function commentFlow(
  input: { contentType: number; contentId: bigint; text: string; parentCommentId: bigint },
  env: IxEnv,
  cache: IxCache
): Promise<{ hash: `0x${string}`; comment: OnChainComment }> {
  if (!cache.pending) {
    env.onStage("preparing");
    const built = buildCommentMetadata(input.text);
    if (!built.ok) throw new FlowError("invalid", built.error);
    assertLive(env);
    if (!(await env.hasSession())) {
      env.onStage("authenticating");
      try {
        await env.signIn();
      } catch (error) {
        if (error instanceof FlowError) throw error;
        if (classifyWalletError(error) === "rejected") throw new FlowError("auth_rejected", "You declined the sign-in request. Nothing was posted.");
        throw new FlowError("auth_failed", "We couldn't verify your wallet. Please try again.");
      }
      assertLive(env);
    }
    const json = canonicalCommentJson(built.metadata);
    let uri = cache.metadata?.json === json ? cache.metadata.uri : null;
    if (!uri) {
      env.onStage("publishing_content");
      uri = await env.uploadMetadata(json);
      cache.metadata = { json, uri };
      cache.verifiedUri = null;
    }
    if (cache.verifiedUri !== uri) {
      env.onStage("verifying_content");
      const sleep = env.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
      let ok = false;
      for (let attempt = 0; attempt < (env.verifyAttempts ?? 4) && !ok; attempt += 1) {
        if (attempt > 0) await sleep(1500 * attempt);
        try {
          const parsed = parseCommentMetadata(await env.fetchMetadata(uri));
          if (parsed.status === "ok" && canonicalCommentJson(parsed.value) === json) ok = true;
          else if (parsed.status !== "ok") break;
        } catch {
          /* gateway not ready yet */
        }
      }
      if (!ok) throw new FlowError("ipfs_unreachable", "Your comment was uploaded but isn't reachable yet. Try again in a moment; it won't be uploaded twice.");
      cache.verifiedUri = uri;
    }
    await send(env, cache, { functionName: "createComment", args: [input.contentType, input.contentId, uri, input.parentCommentId] }, `comment:${input.contentType}:${input.contentId}`);
  }

  const hash = cache.pending!.hash;
  const uri = cache.metadata?.uri ?? "";
  const result = await receipt(env, cache);
  const commentId = extractCommentId(result.logs, env.contract, env.account, uri);
  if (commentId === null) {
    cache.pending = null;
    throw new FlowError("reverted", "The transaction didn't create a comment.");
  }
  let comment: OnChainComment;
  try {
    comment = await env.readComment(commentId, result.blockNumber);
  } catch {
    throw new FlowError("unconfirmed", "Posted, but we couldn't load it yet. Check again in a moment.");
  }
  if (comment.author.toLowerCase() !== env.account.toLowerCase() || comment.contentId !== input.contentId || comment.contentType !== input.contentType || comment.metadataURI !== uri) {
    cache.pending = null;
    throw new FlowError("unknown", "The posted comment didn't match. Refresh to check.");
  }
  Object.assign(cache, createIxCache());
  env.onStage("done", { hash });
  return { hash, comment };
}

/** Hide one's own comment, verified by reading it back. */
export async function hideCommentFlow(commentId: bigint, env: IxEnv, cache: IxCache): Promise<{ hash: `0x${string}` }> {
  const key = `hide:${commentId}`;
  if (cache.pending && cache.pending.key !== key) throw new FlowError("unconfirmed", "Another action is still confirming.");
  if (!cache.pending) await send(env, cache, { functionName: "hideComment", args: [commentId] }, key);
  const hash = cache.pending!.hash;
  const result = await receipt(env, cache);
  let hidden = false;
  try {
    hidden = (await env.readComment(commentId, result.blockNumber)).hidden;
  } catch {
    throw new FlowError("unconfirmed", "Confirmed, but we couldn't refresh it yet.");
  }
  cache.pending = null;
  if (!hidden) throw new FlowError("unknown", "The comment wasn't removed. Refresh to check.");
  env.onStage("done", { hash });
  return { hash };
}

export function toOnChainComment(raw: {
  id: bigint;
  contentType: number;
  contentId: bigint;
  author: `0x${string}`;
  metadataURI: string;
  createdAt: bigint | number;
  hidden: boolean;
  threadRootId: bigint;
  replyToCommentId: bigint;
  likeCount: bigint;
  replyCount: bigint;
  totalReplies: bigint;
}): OnChainComment {
  return {
    id: raw.id,
    contentType: Number(raw.contentType),
    contentId: raw.contentId,
    author: raw.author,
    metadataURI: raw.metadataURI,
    createdAt: Number(raw.createdAt),
    hidden: raw.hidden,
    threadRootId: raw.threadRootId,
    replyToCommentId: raw.replyToCommentId,
    likeCount: Number(raw.likeCount),
    replyCount: Number(raw.replyCount),
    totalReplies: Number(raw.totalReplies),
  };
}
