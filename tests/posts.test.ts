import sharp from "sharp";
import { encodeAbiParameters, encodeEventTopics, type Log } from "viem";
import { describe, expect, it } from "vitest";
import { getPostPath, parsePostId, POST_LIMITS } from "@/config/posts";
import { postRegistryAbi } from "@/lib/blockchain/abi/postRegistry";
import { processProfileImage } from "@/lib/server/imageProcessing";
import { extractCreatedPostId, findPostCreationTx } from "@/lib/posts/chain";
import { clearDraft, draftKey, hasSeenPublishNotice, loadDraft, markPublishNoticeSeen, recallPostTx, rememberPostTx, saveDraft } from "@/lib/posts/drafts";
import { linkifyText, toSafeHref } from "@/lib/posts/linkify";
import { buildPostMetadata, canonicalPostJson, parsePostMetadata, textLength, validateComposerInput } from "@/lib/posts/postMetadata";
import {
  createPublishCache,
  PostPublishError,
  publishPost,
  type ComposerAttachment,
  type PublishEnv,
  type PublishStage,
} from "@/lib/posts/publishWorkflow";
import { IMAGE_RULES, isUploadCategory } from "@/lib/storage/media";
import { createLimiter } from "@/lib/utils/limit";

const IMG = "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const META = "ipfs://QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG";
const ALICE = "0x1111111111111111111111111111111111111111" as const;
const BOB = "0x2222222222222222222222222222222222222222" as const;
const REGISTRY = "0x3333333333333333333333333333333333333333" as const;
const OTHER_CONTRACT = "0x4444444444444444444444444444444444444444" as const;
const HASH = `0x${"ab".repeat(32)}` as const;

const image = (over: Partial<{ uri: string; alt: string; width: number; height: number; mimeType: string }> = {}) => ({
  type: "image",
  uri: IMG,
  width: 1200,
  height: 800,
  mimeType: "image/webp",
  ...over,
});

// ------------------------------------------------------------------ schema
describe("post metadata schema", () => {
  it("accepts text-only, image-only and mixed posts", () => {
    expect(parsePostMetadata({ schemaVersion: 1, type: "post", text: "gm ☀️", media: [] }).status).toBe("ok");
    expect(parsePostMetadata({ schemaVersion: 1, type: "post", text: "", media: [image()] }).status).toBe("ok");
    expect(parsePostMetadata({ schemaVersion: 1, type: "post", text: "Look", media: [image({ alt: "A pink planet" }), image()] }).status).toBe("ok");
  });

  it("rejects empty posts", () => {
    expect(parsePostMetadata({ schemaVersion: 1, type: "post", text: "   \n ", media: [] }).status).toBe("malformed");
    expect(buildPostMetadata({ text: "  ", media: [] }).ok).toBe(false);
    expect(validateComposerInput("   ", 0, [])).toMatch(/Write something/);
  });

  it("enforces the text limit in characters (emoji count as one)", () => {
    const max = "a".repeat(POST_LIMITS.maxTextLength);
    expect(parsePostMetadata({ schemaVersion: 1, type: "post", text: max, media: [] }).status).toBe("ok");
    expect(parsePostMetadata({ schemaVersion: 1, type: "post", text: `${max}a`, media: [] }).status).toBe("malformed");
    const emoji = "🚀".repeat(POST_LIMITS.maxTextLength); // 4000 UTF-16 units, 2000 characters
    expect(textLength(emoji)).toBe(POST_LIMITS.maxTextLength);
    expect(parsePostMetadata({ schemaVersion: 1, type: "post", text: emoji, media: [] }).status).toBe("ok");
    expect(validateComposerInput(`${max}b`, 0, [])).toMatch(/up to 2000/);
  });

  it("enforces the attachment count and media rules", () => {
    const five = Array.from({ length: 5 }, () => image());
    expect(parsePostMetadata({ schemaVersion: 1, type: "post", text: "x", media: five }).status).toBe("malformed");
    expect(validateComposerInput("x", 5, [])).toMatch(/up to 4 images/);
    for (const bad of [
      image({ uri: "https://evil.example/x.png" }),
      image({ uri: "ipfs://not-a-cid" }),
      image({ mimeType: "image/gif" }),
      image({ mimeType: "image/svg+xml" }),
      image({ width: 0 }),
      image({ height: 20_000 }),
      { ...image(), type: "video" },
      image({ alt: "x".repeat(POST_LIMITS.maxAltLength + 1) }),
    ]) {
      expect(parsePostMetadata({ schemaVersion: 1, type: "post", text: "x", media: [bad] }).status).toBe("malformed");
    }
  });

  it("rejects control and bidi-override characters but keeps line breaks", () => {
    expect(parsePostMetadata({ schemaVersion: 1, type: "post", text: "line 1\nline 2", media: [] }).status).toBe("ok");
    expect(parsePostMetadata({ schemaVersion: 1, type: "post", text: "bell\u0007", media: [] }).status).toBe("malformed");
    expect(parsePostMetadata({ schemaVersion: 1, type: "post", text: "abc‮def", media: [] }).status).toBe("malformed");
  });

  it("treats other versions as unsupported and malformed documents safely", () => {
    expect(parsePostMetadata({ schemaVersion: 2, type: "post", text: "x", media: [] }).status).toBe("unsupported");
    expect(parsePostMetadata(null).status).toBe("malformed");
    expect(parsePostMetadata("<script>alert(1)</script>").status).toBe("malformed");
    expect(parsePostMetadata({ schemaVersion: 1, type: "profile", text: "x", media: [] }).status).toBe("malformed");
  });

  it("drops spoofed authorship fields (identity comes from the chain)", () => {
    const parsed = parsePostMetadata({ schemaVersion: 1, type: "post", text: "hi", media: [], author: BOB, postId: 99, createdAt: 1 });
    expect(parsed.status).toBe("ok");
    if (parsed.status !== "ok") return;
    expect(Object.keys(parsed.metadata).sort()).toEqual(["media", "schemaVersion", "text", "type"]);
  });

  it("builds canonical JSON (normalized text, empty alts dropped, stable keys)", () => {
    const built = buildPostMetadata({
      text: "  Hello\r\nworld  \n\n\n\n\nbye ",
      media: [{ uri: IMG, width: 10, height: 20, mimeType: "image/webp", alt: "   " }],
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.metadata.text).toBe("Hello\nworld\n\n\nbye");
    expect(built.metadata.media[0].alt).toBeUndefined();
    const json = canonicalPostJson(built.metadata);
    expect(json).toBe(
      `{"schemaVersion":1,"type":"post","text":"Hello\\nworld\\n\\n\\nbye","media":[{"type":"image","uri":"${IMG}","width":10,"height":20,"mimeType":"image/webp"}]}`
    );
    const reparsed = parsePostMetadata(JSON.parse(json));
    expect(reparsed.status === "ok" && canonicalPostJson(reparsed.metadata)).toBe(json);
  });
});

// ------------------------------------------------------------------- links
describe("safe link detection", () => {
  it("links only http(s) URLs and strips trailing punctuation", () => {
    const segments = linkifyText("See https://avax.network/docs, and (http://example.com/a).");
    const links = segments.filter((s) => s.kind === "link");
    expect(links.map((l) => l.value)).toEqual(["https://avax.network/docs", "http://example.com/a"]);
    expect(segments.map((s) => s.value).join("")).toBe("See https://avax.network/docs, and (http://example.com/a).");
  });

  it("never links javascript:, data: or credential URLs and keeps markup as text", () => {
    for (const text of ["javascript:alert(1)", "data:text/html,<b>x</b>", "<script>alert(1)</script>", "<img src=x onerror=alert(1)>"]) {
      expect(linkifyText(text).every((s) => s.kind === "text")).toBe(true);
    }
    expect(toSafeHref("https://user:pass@example.com")).toBeNull();
    expect(toSafeHref("https://nodot")).toBeNull();
    expect(toSafeHref("https://example.com/path?q=1")).toBe("https://example.com/path?q=1");
  });
});

// ------------------------------------------------------------- media rules
describe("post image processing", () => {
  it("adds a post upload category with proportional resizing", async () => {
    expect(isUploadCategory("post")).toBe(true);
    expect(IMAGE_RULES.post.fit).toBe("inside");
    const input = await sharp({ create: { width: 3000, height: 1000, channels: 3, background: "#ff37c7" } })
      .withExif({ IFD0: { Make: "TestCam" }, IFD3: { GPSLatitude: "33/1 41/1 0/1", GPSLatitudeRef: "N" } })
      .jpeg()
      .toBuffer();
    const result = await processProfileImage(new Uint8Array(input), "post");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect([result.width, result.height]).toEqual([2048, 683]);
    const meta = await sharp(result.bytes).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
    expect(result.bytes.length).toBeLessThanOrEqual(IMAGE_RULES.post.maxOutputBytes);
  });

  it("never upscales small images and rejects unsupported or oversized files", async () => {
    const small = await sharp({ create: { width: 640, height: 480, channels: 3, background: "#000" } }).png().toBuffer();
    const result = await processProfileImage(new Uint8Array(small), "post");
    expect(result.ok && [result.width, result.height]).toEqual([640, 480]);

    const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#000" } }).gif().toBuffer();
    expect(await processProfileImage(new Uint8Array(gif), "post")).toEqual({ ok: false, error: "unsupported_type" });
    const html = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    expect(await processProfileImage(html, "post")).toEqual({ ok: false, error: "unsupported_type" });
    const oversized = new Uint8Array(IMAGE_RULES.post.maxInputBytes + 1);
    oversized.set([0xff, 0xd8, 0xff]);
    expect(await processProfileImage(oversized, "post")).toEqual({ ok: false, error: "too_large" });
  });
});

// ----------------------------------------------------------- chain helpers
function createdLog(address: `0x${string}`, postId: bigint, author: `0x${string}`, uri: string): Log {
  const topics = encodeEventTopics({ abi: postRegistryAbi, eventName: "PostCreated", args: { postId, author } });
  const data = encodeAbiParameters([{ type: "string" }, { type: "uint256" }], [uri, BigInt(1_700_000_000)]);
  return {
    address,
    topics: topics as Log["topics"],
    data,
    blockHash: `0x${"cd".repeat(32)}`,
    blockNumber: BigInt(5),
    logIndex: 0,
    transactionHash: HASH,
    transactionIndex: 0,
    removed: false,
  } as Log;
}

describe("PostCreated decoding", () => {
  it("returns the post id from the configured registry only", () => {
    expect(extractCreatedPostId([createdLog(REGISTRY, BigInt(7), ALICE, META)], REGISTRY, ALICE, META)).toBe(BigInt(7));
    // same event from another contract is ignored
    expect(extractCreatedPostId([createdLog(OTHER_CONTRACT, BigInt(7), ALICE, META)], REGISTRY, ALICE, META)).toBeNull();
    // wrong author or URI is ignored
    expect(extractCreatedPostId([createdLog(REGISTRY, BigInt(7), BOB, META)], REGISTRY, ALICE, META)).toBeNull();
    expect(extractCreatedPostId([createdLog(REGISTRY, BigInt(7), ALICE, IMG)], REGISTRY, ALICE, META)).toBeNull();
  });

  it("finds the creation transaction with a bounded block search", async () => {
    const postBlock = BigInt(1_000_000);
    const timeOf = (n: bigint) => BigInt(1_700_000_000) + (n * BigInt(2)); // 2 s blocks
    let getBlockCalls = 0;
    let getLogsCalls = 0;
    const client = {
      getBlock: async (args: { blockTag?: string; blockNumber?: bigint }) => {
        getBlockCalls += 1;
        const number = args.blockTag === "latest" ? BigInt(2_000_000) : args.blockNumber!;
        return { number, timestamp: timeOf(number) };
      },
      getLogs: async (args: { fromBlock: bigint; toBlock: bigint }) => {
        getLogsCalls += 1;
        return postBlock >= args.fromBlock && postBlock <= args.toBlock ? [{ transactionHash: HASH }] : [];
      },
    };
    const found = await findPostCreationTx(client as never, REGISTRY, BigInt(7), Number(timeOf(postBlock)), { deployBlock: BigInt(10) });
    expect(found).toBe(HASH);
    expect(getBlockCalls).toBeLessThanOrEqual(12);
    expect(getLogsCalls).toBeLessThanOrEqual(4);
  });
});

// ------------------------------------------------------------------ drafts
class MemoryStorage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
}

describe("local drafts", () => {
  it("are scoped per wallet and cleared explicitly", () => {
    const store = new MemoryStorage() as unknown as Storage;
    saveDraft(43113, ALICE, "alice's draft", store);
    expect(loadDraft(43113, ALICE, store)?.text).toBe("alice's draft");
    expect(loadDraft(43113, BOB, store)).toBeNull();
    expect(draftKey(43113, ALICE)).not.toBe(draftKey(43113, BOB));
    saveDraft(43113, ALICE, "   ", store); // empty text removes the draft
    expect(loadDraft(43113, ALICE, store)).toBeNull();
    saveDraft(43113, ALICE, "again", store);
    clearDraft(43113, ALICE, store);
    expect(loadDraft(43113, ALICE, store)).toBeNull();
  });

  it("tracks the first-post notice and remembered tx hashes per wallet/post", () => {
    const store = new MemoryStorage() as unknown as Storage;
    expect(hasSeenPublishNotice(ALICE, store)).toBe(false);
    markPublishNoticeSeen(ALICE, store);
    expect(hasSeenPublishNotice(ALICE, store)).toBe(true);
    expect(hasSeenPublishNotice(BOB, store)).toBe(false);
    rememberPostTx(REGISTRY, BigInt(3), HASH, store);
    expect(recallPostTx(REGISTRY, BigInt(3), store)).toBe(HASH);
    expect(recallPostTx(REGISTRY, BigInt(4), store)).toBeNull();
  });
});

describe("post ids and links", () => {
  it("parses only positive integer ids", () => {
    expect(parsePostId("1")).toBe(BigInt(1));
    expect(parsePostId("42")).toBe(BigInt(42));
    for (const bad of [undefined, "", "0", "-1", "01", "1.5", "abc", "1e3"]) expect(parsePostId(bad)).toBeNull();
    expect(getPostPath(BigInt(42))).toBe("/post/42");
  });
});

describe("bounded concurrency", () => {
  it("never runs more than the limit at once", async () => {
    const limit = createLimiter(2);
    let active = 0;
    let peak = 0;
    await Promise.all(
      Array.from({ length: 6 }, () =>
        limit(async () => {
          active += 1;
          peak = Math.max(peak, active);
          await new Promise((resolve) => setTimeout(resolve, 5));
          active -= 1;
        })
      )
    );
    expect(peak).toBe(2);
  });
});

// --------------------------------------------------------- publish workflow
function attachment(id: string): ComposerAttachment {
  return { id, blob: new Blob([new Uint8Array([1, 2, 3])]), width: 1200, height: 800, mimeType: "image/webp", alt: "" };
}

function setup(over: Partial<PublishEnv> = {}) {
  const calls = { uploads: 0, metadataUploads: 0, submits: 0, signIns: 0, receipts: 0 };
  const stages: PublishStage[] = [];
  let session = true;
  let stored = "";
  const env: PublishEnv = {
    account: ALICE,
    chainId: 43113,
    expectedChainId: 43113,
    registry: REGISTRY,
    getCurrent: () => ({ account: ALICE, chainId: 43113 }),
    hasSession: async () => session,
    signIn: async () => {
      calls.signIns += 1;
      session = true;
    },
    uploadImage: async (item) => {
      calls.uploads += 1;
      return { uri: IMG, width: item.width, height: item.height, mimeType: "image/webp" };
    },
    uploadMetadata: async (json) => {
      calls.metadataUploads += 1;
      stored = json;
      return META;
    },
    fetchMetadata: async () => JSON.parse(stored),
    simulate: async () => undefined,
    estimate: async () => ({ gas: BigInt(120_000), fee: BigInt(1_000) }),
    getBalance: async () => BigInt(10) ** BigInt(18),
    submit: async () => {
      calls.submits += 1;
      return HASH;
    },
    waitForReceipt: async () => {
      calls.receipts += 1;
      return { status: "success", blockNumber: BigInt(5), logs: [createdLog(REGISTRY, BigInt(7), ALICE, META)] };
    },
    readPost: async (postId) => ({ id: postId, author: ALICE, metadataURI: META, createdAt: 1_700_000_000, updatedAt: 0, hidden: false }),
    onStage: (stage) => stages.push(stage),
    sleep: async () => undefined,
    ...over,
  };
  return {
    env,
    calls,
    stages,
    cache: createPublishCache(),
    signOut: () => {
      session = false;
    },
  };
}

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(PostPublishError);
  await promise.catch((error: PostPublishError) => expect(error.code).toBe(code));
}

describe("publishing workflow (mocked wallet, RPC and IPFS)", () => {
  it("publishes a mixed post: uploads, verifies, submits and confirms via PostCreated", async () => {
    const t = setup();
    const result = await publishPost({ text: "Hello Avalanche", attachments: [attachment("a"), attachment("b")] }, t.env, t.cache);
    expect(result.postId).toBe(BigInt(7));
    expect(result.hash).toBe(HASH);
    expect(result.uri).toBe(META);
    expect(t.calls).toMatchObject({ uploads: 2, metadataUploads: 1, submits: 1 });
    const doc = parsePostMetadata(JSON.parse(result.metadataJson!));
    expect(doc.status === "ok" && doc.metadata.media.map((m) => m.uri)).toEqual([IMG, IMG]);
    expect(t.stages).toEqual(
      expect.arrayContaining(["preparing", "uploading_images", "publishing_content", "verifying_content", "preparing_tx", "awaiting_approval", "submitted", "confirming", "published"])
    );
    expect(t.cache.pending).toBeNull();
  });

  it("publishes text-only and image-only posts", async () => {
    const text = setup();
    await publishPost({ text: "just text", attachments: [] }, text.env, text.cache);
    expect(text.calls.uploads).toBe(0);
    const imageOnly = setup();
    await publishPost({ text: "", attachments: [attachment("a")] }, imageOnly.env, imageOnly.cache);
    expect(imageOnly.calls.uploads).toBe(1);
  });

  it("rejects invalid input before any upload or wallet request", async () => {
    const t = setup();
    await expectCode(publishPost({ text: "  ", attachments: [] }, t.env, t.cache), "invalid");
    await expectCode(publishPost({ text: "x".repeat(2001), attachments: [] }, t.env, t.cache), "invalid");
    expect(t.calls.uploads + t.calls.metadataUploads + t.calls.submits).toBe(0);
  });

  it("signs in when there is no session and maps a declined sign-in", async () => {
    const t = setup();
    t.signOut();
    await publishPost({ text: "hi", attachments: [] }, t.env, t.cache);
    expect(t.calls.signIns).toBe(1);

    const declined = setup({ signIn: async () => Promise.reject(Object.assign(new Error("User rejected"), { code: 4001 })) });
    declined.signOut();
    await expectCode(publishPost({ text: "hi", attachments: [] }, declined.env, declined.cache), "auth_rejected");
    expect(declined.calls.metadataUploads).toBe(0);
  });

  it("surfaces upload authorization failures (unauthenticated / unregistered)", async () => {
    const t = setup({ uploadMetadata: async () => Promise.reject(new PostPublishError("no_profile", "Create your profile first.")) });
    await expectCode(publishPost({ text: "hi", attachments: [] }, t.env, t.cache), "no_profile");
    expect(t.calls.submits).toBe(0);
  });

  it("blocks wrong network, disconnected and switched accounts", async () => {
    const wrong = setup({ getCurrent: () => ({ account: ALICE, chainId: 1 }) });
    await expectCode(publishPost({ text: "hi", attachments: [] }, wrong.env, wrong.cache), "wrong_network");
    const gone = setup({ getCurrent: () => ({}) });
    await expectCode(publishPost({ text: "hi", attachments: [] }, gone.env, gone.cache), "not_connected");

    let current: `0x${string}` = ALICE;
    const switched = setup({
      getCurrent: () => ({ account: current, chainId: 43113 }),
      uploadMetadata: async () => {
        current = BOB; // account changes mid-flow
        return META;
      },
      fetchMetadata: async () => ({ schemaVersion: 1, type: "post", text: "hi", media: [] }),
    });
    await expectCode(publishPost({ text: "hi", attachments: [] }, switched.env, switched.cache), "account_changed");
    expect(switched.calls.submits).toBe(0);
  });

  it("stops before the wallet when test AVAX is insufficient", async () => {
    const t = setup({ getBalance: async () => BigInt(10) });
    await expectCode(publishPost({ text: "hi", attachments: [] }, t.env, t.cache), "insufficient_funds");
    expect(t.calls.submits).toBe(0);
  });

  it("maps a ProfileRequired simulation revert", async () => {
    const t = setup({ simulate: async () => Promise.reject(new Error('reverted with custom error "ProfileRequired()"')) });
    await expectCode(publishPost({ text: "hi", attachments: [] }, t.env, t.cache), "no_profile");
  });

  it("keeps uploads after a rejected transaction and retries without re-uploading", async () => {
    let reject = true;
    const t = setup({
      submit: async () => {
        if (reject) throw Object.assign(new Error("User rejected the request."), { name: "UserRejectedRequestError" });
        return HASH;
      },
    });
    const input = { text: "retry me", attachments: [attachment("a"), attachment("b")] };
    await expectCode(publishPost(input, t.env, t.cache), "rejected");
    expect(t.calls).toMatchObject({ uploads: 2, metadataUploads: 1 });
    reject = false;
    const result = await publishPost(input, t.env, t.cache);
    expect(result.postId).toBe(BigInt(7));
    expect(t.calls).toMatchObject({ uploads: 2, metadataUploads: 1 }); // nothing uploaded twice
  });

  it("re-uploads only metadata when just the alt text changed", async () => {
    let reject = true;
    const t = setup({
      submit: async () => {
        if (reject) throw Object.assign(new Error("rejected"), { code: 4001 });
        return HASH;
      },
    });
    const first = attachment("a");
    await expectCode(publishPost({ text: "x", attachments: [first] }, t.env, t.cache), "rejected");
    reject = false;
    await publishPost({ text: "x", attachments: [{ ...first, alt: "A described image" }] }, t.env, t.cache);
    expect(t.calls).toMatchObject({ uploads: 1, metadataUploads: 2 });
  });

  it("retries IPFS read-back and reports unreachable content without losing uploads", async () => {
    let reachable = false;
    const t = setup({
      fetchMetadata: async () => {
        if (!reachable) throw new Error("gateway timeout");
        return { schemaVersion: 1, type: "post", text: "slow gateway", media: [] };
      },
    });
    await expectCode(publishPost({ text: "slow gateway", attachments: [] }, t.env, t.cache), "ipfs_unreachable");
    reachable = true;
    await publishPost({ text: "slow gateway", attachments: [] }, t.env, t.cache);
    expect(t.calls.metadataUploads).toBe(1);
  });

  it("reports a reverted transaction and allows a fresh attempt", async () => {
    const t = setup({ waitForReceipt: async () => ({ status: "reverted", blockNumber: BigInt(5), logs: [] }) });
    await expectCode(publishPost({ text: "hi", attachments: [] }, t.env, t.cache), "reverted");
    expect(t.cache.pending).toBeNull();
  });

  it("keeps the real hash when confirmation is delayed and resumes without re-submitting", async () => {
    let rpcDown = true;
    const t = setup({
      waitForReceipt: async () => {
        if (rpcDown) throw new Error("timeout");
        return { status: "success", blockNumber: BigInt(5), logs: [createdLog(REGISTRY, BigInt(7), ALICE, META)] };
      },
    });
    await expectCode(publishPost({ text: "hi", attachments: [] }, t.env, t.cache), "unconfirmed");
    expect(t.cache.pending?.hash).toBe(HASH);
    rpcDown = false;
    const result = await publishPost({ text: "hi", attachments: [] }, t.env, t.cache);
    expect(result.postId).toBe(BigInt(7));
    expect(t.calls.submits).toBe(1); // never sent twice
  });

  it("refuses success when the event comes from another contract or the record doesn't match", async () => {
    const foreign = setup({
      waitForReceipt: async () => ({ status: "success", blockNumber: BigInt(5), logs: [createdLog(OTHER_CONTRACT, BigInt(7), ALICE, META)] }),
    });
    await expectCode(publishPost({ text: "hi", attachments: [] }, foreign.env, foreign.cache), "reverted");

    const mismatch = setup({
      readPost: async (postId) => ({ id: postId, author: BOB, metadataURI: META, createdAt: 1, updatedAt: 0, hidden: false }),
    });
    await expectCode(publishPost({ text: "hi", attachments: [] }, mismatch.env, mismatch.cache), "unknown");
  });
});
