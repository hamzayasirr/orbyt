import type { Log } from "viem";
import { classifyWalletError } from "@/lib/blockchain/errors";
import { extractCreatedPostId } from "@/lib/posts/chain";
import { buildPostMetadata, canonicalPostJson, parsePostMetadata, validateComposerInput } from "@/lib/posts/postMetadata";
import type { OnChainPost, PostImageMimeType } from "@/types/post";

/**
 * Post publishing state machine, independent of React so it can be tested
 * with mocks. Storage steps and blockchain steps are separate; everything
 * uploaded is cached so retries never re-upload identical content, and a
 * submitted transaction is tracked by its real hash (never re-submitted).
 */

export type PublishStage =
  | "preparing"
  | "authenticating"
  | "uploading_images"
  | "publishing_content"
  | "verifying_content"
  | "preparing_tx"
  | "awaiting_approval"
  | "submitted"
  | "confirming"
  | "published";

export type PublishErrorCode =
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
  | "insufficient_funds"
  | "simulation_failed"
  | "rejected"
  | "reverted"
  | "unconfirmed"
  | "unknown";

export class PostPublishError extends Error {
  constructor(public readonly code: PublishErrorCode, message: string) {
    super(message);
    this.name = "PostPublishError";
  }
}

export interface ComposerAttachment {
  /** Stable local id; uploads are cached per id. */
  id: string;
  blob: Blob;
  width: number;
  height: number;
  mimeType: PostImageMimeType;
  alt: string;
}

export interface PublishInput {
  text: string;
  attachments: ComposerAttachment[];
}

export interface UploadedImage {
  uri: string;
  width: number;
  height: number;
  mimeType: PostImageMimeType;
}

export interface PublishCache {
  images: Map<string, UploadedImage>;
  metadata: { json: string; uri: string } | null;
  verifiedUri: string | null;
  /** A transaction that was submitted but not yet confirmed. */
  pending: { hash: `0x${string}`; uri: string; account: string } | null;
}

export function createPublishCache(): PublishCache {
  return { images: new Map(), metadata: null, verifiedUri: null, pending: null };
}

export interface StageDetail {
  index?: number;
  total?: number;
  /** 0..1 upload progress of the current image, when the browser reports it. */
  progress?: number;
  hash?: `0x${string}`;
}

export interface ReceiptLike {
  status: "success" | "reverted";
  blockNumber: bigint;
  logs: readonly Log[];
}

export interface PublishEnv {
  account: `0x${string}`;
  chainId: number;
  expectedChainId: number;
  registry: `0x${string}`;
  /** Live wallet state, re-checked before uploads and before the wallet request. */
  getCurrent: () => { account?: string; chainId?: number };
  hasSession: () => Promise<boolean>;
  signIn: () => Promise<void>;
  uploadImage: (attachment: ComposerAttachment, onProgress: (fraction: number) => void) => Promise<UploadedImage>;
  uploadMetadata: (json: string) => Promise<string>;
  fetchMetadata: (uri: string) => Promise<unknown>;
  simulate: (uri: string) => Promise<void>;
  estimate: (uri: string) => Promise<{ gas: bigint; fee: bigint }>;
  getBalance: () => Promise<bigint>;
  submit: (uri: string, gas: bigint) => Promise<`0x${string}`>;
  waitForReceipt: (hash: `0x${string}`) => Promise<ReceiptLike>;
  readPost: (postId: bigint, blockNumber: bigint) => Promise<OnChainPost>;
  onStage: (stage: PublishStage, detail?: StageDetail) => void;
  sleep?: (ms: number) => Promise<void>;
  verifyAttempts?: number;
}

export interface PublishResult {
  postId: bigint;
  hash: `0x${string}`;
  uri: string;
  post: OnChainPost;
  /** Canonical metadata JSON that was verified on IPFS, when known. */
  metadataJson: string | null;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function assertLive(env: PublishEnv) {
  const current = env.getCurrent();
  if (!current.account) throw new PostPublishError("not_connected", "Connect your wallet to publish.");
  if (current.account.toLowerCase() !== env.account.toLowerCase()) {
    throw new PostPublishError("account_changed", "Your wallet account changed. Review your post and publish again.");
  }
  if (current.chainId !== env.expectedChainId) {
    throw new PostPublishError("wrong_network", "Switch your wallet to Avalanche Fuji to publish.");
  }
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

function mapSimulationError(error: unknown): PostPublishError {
  const text = errorText(error);
  if (/ProfileRequired/.test(text)) return new PostPublishError("no_profile", "This wallet needs a profile before it can publish.");
  if (/InvalidMetadataURI/.test(text)) return new PostPublishError("invalid", "The post content reference was rejected. Please try again.");
  if (/insufficient funds/i.test(text)) {
    return new PostPublishError("insufficient_funds", "You need a little test AVAX to pay the network fee for publishing.");
  }
  return new PostPublishError("simulation_failed", "Publishing would fail right now. Please try again in a moment.");
}

async function confirm(env: PublishEnv, cache: PublishCache): Promise<PublishResult> {
  const pending = cache.pending!;
  env.onStage("confirming", { hash: pending.hash });
  let receipt: ReceiptLike;
  try {
    receipt = await env.waitForReceipt(pending.hash);
  } catch {
    // Temporary RPC trouble is not proof of failure: keep the real hash.
    throw new PostPublishError(
      "unconfirmed",
      "Your post was submitted, but we couldn't confirm it yet. Check again in a moment. Don't publish it twice."
    );
  }
  if (receipt.status !== "success") {
    cache.pending = null;
    throw new PostPublishError("reverted", "The publishing transaction failed on Avalanche Fuji. Your draft is still here.");
  }
  const postId = extractCreatedPostId(receipt.logs as Log[], env.registry, env.account, pending.uri);
  if (postId === null) {
    cache.pending = null;
    throw new PostPublishError("reverted", "The transaction didn't create a post. Your draft is still here.");
  }
  let post: OnChainPost;
  try {
    post = await env.readPost(postId, receipt.blockNumber);
  } catch {
    throw new PostPublishError("unconfirmed", "Your post was published, but we couldn't load it yet. Check again in a moment.");
  }
  if (post.author.toLowerCase() !== env.account.toLowerCase() || post.metadataURI !== pending.uri || post.id !== postId) {
    cache.pending = null;
    throw new PostPublishError("unknown", "The published post didn't match what you sent. Please contact support.");
  }
  const result: PublishResult = {
    postId,
    hash: pending.hash,
    uri: pending.uri,
    post,
    metadataJson: cache.metadata?.uri === pending.uri ? cache.metadata.json : null,
  };
  cache.images.clear();
  cache.metadata = null;
  cache.verifiedUri = null;
  cache.pending = null;
  env.onStage("published", { hash: result.hash });
  return result;
}

/** Runs (or resumes) a publication. Throws PostPublishError on any failure. */
export async function publishPost(input: PublishInput, env: PublishEnv, cache: PublishCache): Promise<PublishResult> {
  const sleep = env.sleep ?? defaultSleep;

  // Resume a submitted transaction instead of sending a new one.
  if (cache.pending) {
    if (cache.pending.account.toLowerCase() !== env.account.toLowerCase()) {
      throw new PostPublishError("account_changed", "Your wallet account changed while a post was confirming.");
    }
    return confirm(env, cache);
  }

  env.onStage("preparing");
  const inputError = validateComposerInput(
    input.text,
    input.attachments.length,
    input.attachments.map((item) => item.alt)
  );
  if (inputError) throw new PostPublishError("invalid", inputError);
  assertLive(env);

  // Server session (one gasless signature, reused while valid).
  if (!(await env.hasSession())) {
    env.onStage("authenticating");
    try {
      await env.signIn();
    } catch (error) {
      if (error instanceof PostPublishError) throw error;
      if (classifyWalletError(error) === "rejected") {
        throw new PostPublishError("auth_rejected", "You declined the sign-in request. Nothing was published.");
      }
      throw new PostPublishError("auth_failed", "We couldn't verify your wallet. Please try again.");
    }
    assertLive(env);
  }

  // Upload only images that haven't been uploaded yet.
  const uploaded: UploadedImage[] = [];
  const total = input.attachments.length;
  for (let index = 0; index < total; index += 1) {
    const attachment = input.attachments[index];
    const cached = cache.images.get(attachment.id);
    if (cached) {
      uploaded.push(cached);
      continue;
    }
    env.onStage("uploading_images", { index, total });
    const result = await env.uploadImage(attachment, (progress) => env.onStage("uploading_images", { index, total, progress }));
    cache.images.set(attachment.id, result);
    uploaded.push(result);
  }

  const built = buildPostMetadata({
    text: input.text,
    media: uploaded.map((image, index) => ({ ...image, alt: input.attachments[index].alt })),
  });
  if (!built.ok) throw new PostPublishError("invalid", built.error);
  const json = canonicalPostJson(built.metadata);

  let uri = cache.metadata?.json === json ? cache.metadata.uri : null;
  if (!uri) {
    env.onStage("publishing_content");
    uri = await env.uploadMetadata(json);
    cache.metadata = { json, uri };
    cache.verifiedUri = null;
  }

  // Confirm the document is retrievable and identical through public gateways.
  if (cache.verifiedUri !== uri) {
    env.onStage("verifying_content");
    const attempts = env.verifyAttempts ?? 4;
    let verified = false;
    for (let attempt = 0; attempt < attempts && !verified; attempt += 1) {
      if (attempt > 0) await sleep(1500 * attempt);
      try {
        const fetched = await env.fetchMetadata(uri);
        const parsed = parsePostMetadata(fetched);
        if (parsed.status === "ok" && canonicalPostJson(parsed.metadata) === json) verified = true;
        else if (parsed.status !== "ok") break; // content problem, waiting won't help
      } catch {
        /* gateway not ready yet: retry */
      }
    }
    if (!verified) {
      throw new PostPublishError(
        "ipfs_unreachable",
        "Your post was uploaded but isn't reachable on IPFS yet. Wait a moment and try again. Nothing will be uploaded twice."
      );
    }
    cache.verifiedUri = uri;
  }

  // Prepare the transaction (re-check wallet + network first).
  assertLive(env);
  env.onStage("preparing_tx");
  try {
    await env.simulate(uri);
  } catch (error) {
    throw mapSimulationError(error);
  }
  let estimate: { gas: bigint; fee: bigint };
  let balance: bigint;
  try {
    [estimate, balance] = await Promise.all([env.estimate(uri), env.getBalance()]);
  } catch (error) {
    throw mapSimulationError(error);
  }
  if (balance < estimate.fee) {
    throw new PostPublishError("insufficient_funds", "You need a little test AVAX to pay the network fee for publishing.");
  }

  // Explicit wallet approval.
  assertLive(env);
  env.onStage("awaiting_approval");
  let hash: `0x${string}`;
  try {
    hash = await env.submit(uri, estimate.gas);
  } catch (error) {
    if (classifyWalletError(error) === "rejected") {
      throw new PostPublishError("rejected", "You declined the transaction. Nothing was published, and your draft is still here.");
    }
    if (/insufficient funds/i.test(errorText(error))) {
      throw new PostPublishError("insufficient_funds", "You need a little test AVAX to pay the network fee for publishing.");
    }
    throw new PostPublishError("unknown", "Your wallet couldn't send the transaction. Please try again.");
  }
  cache.pending = { hash, uri, account: env.account };
  env.onStage("submitted", { hash });
  return confirm(env, cache);
}
