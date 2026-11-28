import { encodeAbiParameters, encodeEventTopics, type Log } from "viem";
import { describe, expect, it } from "vitest";
import { socialInteractionsAbi } from "@/lib/blockchain/abi/socialInteractions";
import { buildCommentMetadata, canonicalCommentJson, parseCommentMetadata } from "@/lib/interactions/metadata";
import {
  commentFlow,
  createIxCache,
  extractCommentId,
  FlowError,
  hideCommentFlow,
  likeFlow,
  type IxEnv,
  type OnChainComment,
} from "@/lib/interactions/workflows";

const URI = "ipfs://QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG";
const ALICE = "0x1111111111111111111111111111111111111111" as const;
const BOB = "0x2222222222222222222222222222222222222222" as const;
const IX = "0x3333333333333333333333333333333333333333" as const;
const OTHER = "0x4444444444444444444444444444444444444444" as const;
const HASH = `0x${"ab".repeat(32)}` as const;

function created(address: `0x${string}`, author: `0x${string}`, uri = URI, id = BigInt(7)): Log {
  const topics = encodeEventTopics({ abi: socialInteractionsAbi, eventName: "CommentCreated", args: { commentId: id, contentId: BigInt(1), author } });
  const data = encodeAbiParameters([{ type: "uint8" }, { type: "uint256" }, { type: "uint256" }, { type: "string" }], [0, BigInt(0), BigInt(0), uri]);
  return { address, topics: topics as Log["topics"], data, blockHash: `0x${"cd".repeat(32)}`, blockNumber: BigInt(5), logIndex: 0, transactionHash: HASH, transactionIndex: 0, removed: false } as Log;
}

const comment = (over: Partial<OnChainComment> = {}): OnChainComment => ({
  id: BigInt(7), contentType: 0, contentId: BigInt(1), author: ALICE, metadataURI: URI, createdAt: 1, hidden: false,
  threadRootId: BigInt(0), replyToCommentId: BigInt(0), likeCount: 0, replyCount: 0, totalReplies: 0, ...over,
});

function setup(over: Partial<IxEnv> = {}) {
  const calls = { uploads: 0, submits: [] as string[], signIns: 0 };
  let stored = "";
  let liked = false;
  let hidden = false;
  const env: IxEnv = {
    account: ALICE, expectedChainId: 43113, contract: IX,
    getCurrent: () => ({ account: ALICE, chainId: 43113 }),
    hasSession: async () => true,
    signIn: async () => void (calls.signIns += 1),
    uploadMetadata: async (json) => { calls.uploads += 1; stored = json; return URI; },
    fetchMetadata: async () => JSON.parse(stored),
    simulate: async () => undefined,
    estimate: async () => ({ gas: BigInt(100_000), fee: BigInt(1_000) }),
    getAvaxBalance: async () => BigInt(10) ** BigInt(18),
    submit: async (call) => {
      calls.submits.push(call.functionName);
      if (call.functionName === "likeContent") liked = true;
      if (call.functionName === "unlikeContent") liked = false;
      if (call.functionName === "hideComment") hidden = true;
      return HASH;
    },
    waitForReceipt: async () => ({ status: "success", blockNumber: BigInt(5), logs: [created(IX, ALICE)] }),
    readLiked: async () => liked,
    readComment: async () => comment({ hidden }),
    onStage: () => undefined,
    sleep: async () => undefined,
    ...over,
  };
  return { env, calls, cache: createIxCache() };
}

async function expectCode(promise: Promise<unknown>, code: string) {
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(FlowError);
  expect((error as FlowError).code).toBe(code);
}

describe("comment metadata", () => {
  it("accepts text with emoji and line breaks; rejects empty, too long, control chars", () => {
    const built = buildCommentMetadata("  Great idea 🚀\nCount me in ");
    expect(built.ok && built.metadata.text).toBe("Great idea 🚀\nCount me in");
    expect(buildCommentMetadata("   ").ok).toBe(false);
    expect(buildCommentMetadata("a".repeat(1001)).ok).toBe(false);
    expect(buildCommentMetadata("🚀".repeat(1000)).ok).toBe(true);
    expect(buildCommentMetadata("bad\u0007").ok).toBe(false);
  });

  it("drops spoofed author/parent fields and flags other versions/types", () => {
    const parsed = parseCommentMetadata({ schemaVersion: 1, type: "comment", text: "<script>x</script>", author: BOB, parentCommentId: 3 });
    expect(parsed.status === "ok" && Object.keys(parsed.value).sort()).toEqual(["schemaVersion", "text", "type"]);
    expect(parseCommentMetadata({ schemaVersion: 2, type: "comment", text: "x" }).status).toBe("unsupported");
    expect(parseCommentMetadata({ schemaVersion: 1, type: "post", text: "x", media: [] }).status).toBe("malformed");
    const ok = buildCommentMetadata("hi");
    expect(ok.ok && canonicalCommentJson(ok.metadata)).toBe('{"schemaVersion":1,"type":"comment","text":"hi"}');
  });

  it("decodes CommentCreated only from the configured contract and author", () => {
    expect(extractCommentId([created(IX, ALICE)], IX, ALICE, URI)).toBe(BigInt(7));
    expect(extractCommentId([created(OTHER, ALICE)], IX, ALICE, URI)).toBeNull();
    expect(extractCommentId([created(IX, BOB)], IX, ALICE, URI)).toBeNull();
  });
});

describe("interaction workflows (mocked wallet/RPC/IPFS)", () => {
  it("likes and unlikes, verified by reading the on-chain liked state", async () => {
    const t = setup();
    await likeFlow({ contentType: 0, contentId: BigInt(1), like: true }, t.env, t.cache);
    await likeFlow({ contentType: 0, contentId: BigInt(1), like: false }, t.env, t.cache);
    expect(t.calls.submits).toEqual(["likeContent", "unlikeContent"]);
  });

  it("maps duplicate likes, unregistered wallets, rejections and wrong network", async () => {
    const dup = setup({ simulate: async () => Promise.reject(new Error('reverted with custom error "AlreadyLiked()"')) });
    await expectCode(likeFlow({ contentType: 1, contentId: BigInt(1), like: true }, dup.env, dup.cache), "not_allowed");
    const noProfile = setup({ simulate: async () => Promise.reject(new Error("ProfileRequired()")) });
    await expectCode(likeFlow({ contentType: 1, contentId: BigInt(1), like: true }, noProfile.env, noProfile.cache), "no_profile");
    const rejected = setup({ submit: async () => Promise.reject(Object.assign(new Error("denied"), { code: 4001 })) });
    await expectCode(likeFlow({ contentType: 0, contentId: BigInt(1), like: true }, rejected.env, rejected.cache), "rejected");
    const wrong = setup({ getCurrent: () => ({ account: ALICE, chainId: 1 }) });
    await expectCode(likeFlow({ contentType: 0, contentId: BigInt(1), like: true }, wrong.env, wrong.cache), "wrong_network");
  });

  it("keeps a delayed like's hash and confirms without re-sending", async () => {
    let down = true;
    const t = setup();
    const baseWait = t.env.waitForReceipt;
    t.env.waitForReceipt = async (hash) => {
      if (down) throw new Error("timeout");
      return baseWait(hash);
    };
    await expectCode(likeFlow({ contentType: 0, contentId: BigInt(1), like: true }, t.env, t.cache), "unconfirmed");
    down = false;
    await likeFlow({ contentType: 0, contentId: BigInt(1), like: true }, t.env, t.cache);
    expect(t.calls.submits).toEqual(["likeContent"]);
  });

  it("posts a comment, signing in first when needed, and verifies the record", async () => {
    const t = setup({ hasSession: async () => false });
    const result = await commentFlow({ contentType: 0, contentId: BigInt(1), text: "Nice!", parentCommentId: BigInt(0) }, t.env, t.cache);
    expect(result.comment.id).toBe(BigInt(7));
    expect(t.calls).toMatchObject({ uploads: 1, signIns: 1, submits: ["createComment"] });
  });

  it("retries a rejected comment without re-uploading the same text", async () => {
    let reject = true;
    const t = setup();
    const baseSubmit = t.env.submit;
    t.env.submit = async (call, gas) => {
      if (reject) throw Object.assign(new Error("denied"), { name: "UserRejectedRequestError" });
      return baseSubmit(call, gas);
    };
    const input = { contentType: 1, contentId: BigInt(1), text: "Reply text", parentCommentId: BigInt(3) };
    await expectCode(commentFlow(input, t.env, t.cache), "rejected");
    reject = false;
    t.env.readComment = async () => comment({ contentType: 1 });
    await commentFlow(input, t.env, t.cache);
    expect(t.calls.uploads).toBe(1);
  });

  it("rejects empty comments and invalid reply parents", async () => {
    const t = setup();
    await expectCode(commentFlow({ contentType: 0, contentId: BigInt(1), text: "  ", parentCommentId: BigInt(0) }, t.env, t.cache), "invalid");
    const bad = setup({ simulate: async () => Promise.reject(new Error("InvalidParentComment(9)")) });
    await expectCode(commentFlow({ contentType: 0, contentId: BigInt(1), text: "x", parentCommentId: BigInt(9) }, bad.env, bad.cache), "not_allowed");
  });

  it("refuses success when the event comes from another contract", async () => {
    const t = setup({ waitForReceipt: async () => ({ status: "success", blockNumber: BigInt(5), logs: [created(OTHER, ALICE)] }) });
    await expectCode(commentFlow({ contentType: 0, contentId: BigInt(1), text: "x", parentCommentId: BigInt(0) }, t.env, t.cache), "reverted");
  });

  it("hides one's own comment and maps unauthorized hiding", async () => {
    const t = setup();
    await hideCommentFlow(BigInt(7), t.env, t.cache);
    expect(t.calls.submits).toEqual(["hideComment"]);
    const other = setup({ simulate: async () => Promise.reject(new Error("NotCommentAuthor(7)")) });
    await expectCode(hideCommentFlow(BigInt(7), other.env, other.cache), "not_allowed");
  });
});
