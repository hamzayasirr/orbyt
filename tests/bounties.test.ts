import { encodeAbiParameters, encodeEventTopics, type Log } from "viem";
import { describe, expect, it } from "vitest";
import { BOUNTY_LIMITS, parseBountyId, toBountyCategory } from "@/config/bounties";
import { bountyEscrowAbi } from "@/lib/blockchain/abi/bountyEscrow";
import { deriveBountyPhase, formatRemaining } from "@/lib/bounties/chain";
import {
  buildBountyMetadata,
  buildSubmissionMetadata,
  canonicalBountyJson,
  parseBountyMetadata,
  parseSubmissionMetadata,
} from "@/lib/bounties/metadata";
import {
  BountyFlowError,
  createBountyFlow,
  createBountyFlowCache,
  extractCreatedBountyId,
  settleBountyFlow,
  submitSolutionFlow,
  validateBountyTiming,
  type BountyStage,
  type CreateEnv,
  type SubmitEnv,
} from "@/lib/bounties/workflows";
import type { ComposerAttachment } from "@/lib/posts/publishWorkflow";
import type { OnChainBounty } from "@/types/bounty";

const IMG = "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const META = "ipfs://QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG";
const ALICE = "0x1111111111111111111111111111111111111111" as const;
const BOB = "0x2222222222222222222222222222222222222222" as const;
const ESCROW = "0x3333333333333333333333333333333333333333" as const;
const OTHER = "0x4444444444444444444444444444444444444444" as const;
const H1 = `0x${"a1".repeat(32)}` as const;
const H2 = `0x${"b2".repeat(32)}` as const;
const ORBT = (n: number) => BigInt(n) * BigInt(10) ** BigInt(18);
const NOW = 1_800_000_000;
const DEADLINE = NOW + 7 * 86_400;

function log(eventName: "BountyCreated" | "SolutionSubmitted" | "WinnerSelected" | "BountyRefunded", args: Record<string, unknown>, address: `0x${string}` = ESCROW): Log {
  const topics = encodeEventTopics({ abi: bountyEscrowAbi, eventName, args } as never);
  const data =
    eventName === "BountyCreated"
      ? encodeAbiParameters([{ type: "uint256" }, { type: "string" }, { type: "uint64" }, { type: "uint64" }], [args.reward as bigint, args.metadataURI as string, BigInt(DEADLINE), BigInt(DEADLINE + 172_800)])
      : eventName === "SolutionSubmitted"
        ? encodeAbiParameters([{ type: "string" }], [args.metadataURI as string])
        : encodeAbiParameters([{ type: "uint256" }], [args.reward as bigint]);
  return { address, topics: topics as Log["topics"], data, blockHash: `0x${"cd".repeat(32)}`, blockNumber: BigInt(9), logIndex: 0, transactionHash: H2, transactionIndex: 0, removed: false } as Log;
}

const bountyRecord = (over: Partial<OnChainBounty> = {}): OnChainBounty => ({
  id: BigInt(1),
  creator: ALICE,
  metadataURI: META,
  reward: ORBT(100),
  createdAt: NOW,
  submissionDeadline: DEADLINE,
  settlementDeadline: DEADLINE + 172_800,
  settledAt: 0,
  status: "open",
  winningSubmissionId: BigInt(0),
  submissionCount: 0,
  ...over,
});

// ------------------------------------------------------------------ schema
describe("bounty + submission metadata", () => {
  it("accepts valid bounty metadata and builds canonical JSON", () => {
    const built = buildBountyMetadata({ title: "  Design   a logo ", description: "Minimal mark\r\nfor ORBYT", category: "Design", media: [{ uri: IMG, width: 10, height: 10, mimeType: "image/webp" }] });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.metadata.title).toBe("Design a logo");
    expect(built.metadata.description).toBe("Minimal mark\nfor ORBYT");
    const reparsed = parseBountyMetadata(JSON.parse(canonicalBountyJson(built.metadata)));
    expect(reparsed.status).toBe("ok");
  });

  it("rejects empty or oversized titles/descriptions, too many images and bad media", () => {
    expect(buildBountyMetadata({ title: " ", description: "x", category: "Design", media: [] }).ok).toBe(false);
    expect(buildBountyMetadata({ title: "x", description: "  ", category: "Design", media: [] }).ok).toBe(false);
    expect(buildBountyMetadata({ title: "a".repeat(BOUNTY_LIMITS.maxTitleLength + 1), description: "x", category: "Design", media: [] }).ok).toBe(false);
    expect(buildBountyMetadata({ title: "x", description: "a".repeat(BOUNTY_LIMITS.maxDescriptionLength + 1), category: "Design", media: [] }).ok).toBe(false);
    const five = Array.from({ length: 5 }, () => ({ uri: IMG, width: 1, height: 1, mimeType: "image/webp" as const }));
    expect(buildBountyMetadata({ title: "x", description: "y", category: "Design", media: five }).ok).toBe(false);
    expect(parseBountyMetadata({ schemaVersion: 1, type: "bounty", title: "x", description: "y", category: "Design", media: [{ type: "image", uri: "https://evil.example/a.png", width: 1, height: 1, mimeType: "image/webp" }] }).status).toBe("malformed");
  });

  it("ignores spoofed money/ownership fields and flags other versions or types", () => {
    const parsed = parseBountyMetadata({ schemaVersion: 1, type: "bounty", title: "x", description: "y", category: "Writing", media: [], reward: "999999", creator: BOB, deadline: 1 });
    expect(parsed.status === "ok" && Object.keys(parsed.value).sort()).toEqual(["category", "description", "media", "schemaVersion", "title", "type"]);
    expect(parseBountyMetadata({ schemaVersion: 2, type: "bounty" }).status).toBe("unsupported");
    expect(parseBountyMetadata({ schemaVersion: 1, type: "post", text: "x", media: [] }).status).toBe("malformed");
    expect(toBountyCategory("Something new")).toBe("Other");
  });

  it("validates submissions: text, images or links required; only safe http(s) links", () => {
    expect(buildSubmissionMetadata({ text: "My solution", media: [], links: [] }).ok).toBe(true);
    expect(buildSubmissionMetadata({ text: "", media: [], links: ["github.com/me/work"] }).ok).toBe(true);
    const normalized = buildSubmissionMetadata({ text: "", media: [], links: ["github.com/me/work"] });
    expect(normalized.ok && normalized.metadata.links).toEqual(["https://github.com/me/work"]);
    expect(buildSubmissionMetadata({ text: " ", media: [], links: [] }).ok).toBe(false);
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "https://user:pw@example.com", "ftp://example.com/x"]) {
      expect(buildSubmissionMetadata({ text: "x", media: [], links: [bad] }).ok).toBe(false);
    }
    expect(buildSubmissionMetadata({ text: "x", media: [], links: Array.from({ length: 6 }, (_, i) => `https://e.com/${i}`) }).ok).toBe(false);
    expect(buildSubmissionMetadata({ text: "a".repeat(BOUNTY_LIMITS.maxSubmissionTextLength + 1), media: [], links: [] }).ok).toBe(false);
    expect(parseSubmissionMetadata({ schemaVersion: 1, type: "bounty-submission", text: "x", media: [], links: [], winner: true }).status).toBe("ok");
  });
});

// ------------------------------------------------------------- chain helpers
describe("bounty phases and ids", () => {
  it("derives phases from status and both deadlines", () => {
    const b = bountyRecord();
    expect(deriveBountyPhase(b, DEADLINE)).toBe("accepting");
    expect(deriveBountyPhase(b, DEADLINE + 1)).toBe("under_review");
    expect(deriveBountyPhase(b, DEADLINE + 172_800)).toBe("under_review");
    expect(deriveBountyPhase(b, DEADLINE + 172_801)).toBe("refund_available");
    expect(deriveBountyPhase({ ...b, status: "completed" }, DEADLINE + 999_999)).toBe("completed");
    expect(deriveBountyPhase({ ...b, status: "refunded" }, NOW)).toBe("refunded");
    expect(formatRemaining(90_061)).toBe("1d 1h");
    expect(parseBountyId("12")).toBe(BigInt(12));
    expect(parseBountyId("0")).toBeNull();
  });

  it("validates UI deadlines (≥ 1 h, ≤ 90 days)", () => {
    expect(validateBountyTiming(NOW + 3599, NOW)).toMatch(/1 hour/);
    expect(validateBountyTiming(NOW + 3600, NOW)).toBeNull();
    expect(validateBountyTiming(NOW + 91 * 86_400, NOW)).toMatch(/90 days/);
  });

  it("decodes BountyCreated only from the configured escrow, creator and URI", () => {
    const created = log("BountyCreated", { bountyId: BigInt(5), creator: ALICE, reward: ORBT(10), metadataURI: META });
    expect(extractCreatedBountyId([created], ESCROW, ALICE, META)).toBe(BigInt(5));
    expect(extractCreatedBountyId([log("BountyCreated", { bountyId: BigInt(5), creator: ALICE, reward: ORBT(10), metadataURI: META }, OTHER)], ESCROW, ALICE, META)).toBeNull();
    expect(extractCreatedBountyId([created], ESCROW, BOB, META)).toBeNull();
    expect(extractCreatedBountyId([created], ESCROW, ALICE, IMG)).toBeNull();
  });
});

// ---------------------------------------------------------------- workflows
function attachment(id: string): ComposerAttachment {
  return { id, blob: new Blob([new Uint8Array([1])]), width: 800, height: 600, mimeType: "image/webp", alt: "" };
}

function setup(over: Partial<CreateEnv & SubmitEnv> = {}) {
  const calls = { uploads: 0, metadata: 0, approvals: 0, submits: [] as string[], receipts: 0 };
  const stages: BountyStage[] = [];
  let stored = "";
  let allowance = BigInt(0);
  let bounty = bountyRecord();
  const env: CreateEnv & SubmitEnv = {
    account: ALICE,
    expectedChainId: 43113,
    escrow: ESCROW,
    getCurrent: () => ({ account: ALICE, chainId: 43113 }),
    hasSession: async () => true,
    signIn: async () => undefined,
    uploadImage: async (item) => {
      calls.uploads += 1;
      return { uri: IMG, width: item.width, height: item.height, mimeType: "image/webp" };
    },
    uploadMetadata: async (json) => {
      calls.metadata += 1;
      stored = json;
      return META;
    },
    fetchMetadata: async () => JSON.parse(stored),
    simulate: async () => undefined,
    estimate: async () => ({ gas: BigInt(200_000), fee: BigInt(1_000) }),
    getAvaxBalance: async () => ORBT(1),
    submit: async (call) => {
      calls.submits.push(call.functionName);
      return H2;
    },
    waitForReceipt: async (hash) => {
      calls.receipts += 1;
      if (hash === H1) {
        allowance = ORBT(100);
        return { status: "success", blockNumber: BigInt(8), logs: [] };
      }
      const last = calls.submits.at(-1);
      if (last === "createBounty") return { status: "success", blockNumber: BigInt(9), logs: [log("BountyCreated", { bountyId: BigInt(1), creator: ALICE, reward: ORBT(100), metadataURI: META })] };
      if (last === "submitSolution") return { status: "success", blockNumber: BigInt(9), logs: [log("SolutionSubmitted", { bountyId: BigInt(1), submissionId: BigInt(3), submitter: ALICE, metadataURI: META })] };
      if (last === "selectWinner") {
        bounty = bountyRecord({ status: "completed", winningSubmissionId: BigInt(3) });
        return { status: "success", blockNumber: BigInt(9), logs: [log("WinnerSelected", { bountyId: BigInt(1), submissionId: BigInt(3), winner: BOB, reward: ORBT(100) })] };
      }
      bounty = bountyRecord({ status: "refunded" });
      return { status: "success", blockNumber: BigInt(9), logs: [log("BountyRefunded", { bountyId: BigInt(1), creator: ALICE, reward: ORBT(100) })] };
    },
    readBounty: async () => bounty,
    readSubmission: async (id) => ({ id, bountyId: BigInt(1), submitter: ALICE, metadataURI: META, submittedAt: NOW }),
    getOrbtBalance: async () => ORBT(500),
    getAllowance: async () => allowance,
    approve: async () => {
      calls.approvals += 1;
      return H1;
    },
    onStage: (stage) => stages.push(stage),
    sleep: async () => undefined,
    ...over,
  };
  return { env, calls, stages, cache: createBountyFlowCache(), setAllowance: (v: bigint) => (allowance = v) };
}

const input = (over: Partial<Parameters<typeof createBountyFlow>[0]> = {}) => ({
  title: "Design a logo",
  description: "Minimal mark for ORBYT.",
  category: "Design",
  attachments: [attachment("a")],
  reward: ORBT(100),
  submissionDeadline: DEADLINE,
  now: NOW,
  ...over,
});

async function expectCode(promise: Promise<unknown>, code: string) {
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(BountyFlowError);
  expect((error as BountyFlowError).code).toBe(code);
}

describe("create bounty workflow (mocked wallet/RPC/IPFS)", () => {
  it("uploads, approves exactly the reward, creates and verifies the escrowed bounty", async () => {
    let approved: bigint | null = null;
    const t = setup();
    t.env.approve = async (amount) => {
      approved = amount;
      t.calls.approvals += 1;
      return H1;
    };
    const result = await createBountyFlow(input(), t.env, t.cache);
    expect(result.bountyId).toBe(BigInt(1));
    expect(result.bounty.reward).toBe(ORBT(100));
    expect(approved).toBe(ORBT(100)); // never unlimited
    expect(t.calls).toMatchObject({ uploads: 1, metadata: 1, approvals: 1, submits: ["createBounty"] });
    expect(t.stages).toEqual(expect.arrayContaining(["uploading_images", "publishing_content", "verifying_content", "approving", "approval_confirming", "awaiting_approval", "confirming", "done"]));
  });

  it("skips approval when the allowance already covers the reward", async () => {
    const t = setup();
    t.setAllowance(ORBT(100));
    await createBountyFlow(input(), t.env, t.cache);
    expect(t.calls.approvals).toBe(0);
  });

  it("rejects invalid input, insufficient ORBT and insufficient AVAX before any wallet request", async () => {
    const t = setup();
    await expectCode(createBountyFlow(input({ reward: BigInt(0) }), t.env, t.cache), "invalid");
    await expectCode(createBountyFlow(input({ submissionDeadline: NOW + 60 }), t.env, t.cache), "invalid");
    await expectCode(createBountyFlow(input({ title: "" }), t.env, t.cache), "invalid");
    await expectCode(createBountyFlow(input({ reward: ORBT(501) }), t.env, t.cache), "insufficient_orbt");
    expect(t.calls.uploads + t.calls.approvals + t.calls.submits.length).toBe(0);

    const poor = setup({ getAvaxBalance: async () => BigInt(1) });
    poor.setAllowance(ORBT(100));
    await expectCode(createBountyFlow(input(), poor.env, poor.cache), "insufficient_funds");
    expect(poor.calls.submits).toHaveLength(0);
  });

  it("reports a declined approval clearly (no bounty, no tokens moved)", async () => {
    const t = setup({ approve: async () => Promise.reject(Object.assign(new Error("User rejected"), { code: 4001 })) });
    await expectCode(createBountyFlow(input(), t.env, t.cache), "approval_rejected");
    expect(t.calls.submits).toHaveLength(0);
  });

  it("after approval succeeds but creation is rejected, retries without re-approving or re-uploading", async () => {
    let reject = true;
    const t = setup();
    const baseSubmit = t.env.submit;
    t.env.submit = async (call, gas) => {
      if (reject) throw Object.assign(new Error("rejected"), { name: "UserRejectedRequestError" });
      return baseSubmit(call, gas);
    };
    await expectCode(createBountyFlow(input(), t.env, t.cache), "rejected");
    expect(t.calls).toMatchObject({ uploads: 1, metadata: 1, approvals: 1 });
    reject = false;
    const result = await createBountyFlow(input(), t.env, t.cache);
    expect(result.bountyId).toBe(BigInt(1));
    expect(t.calls).toMatchObject({ uploads: 1, metadata: 1, approvals: 1 });
  });

  it("keeps the real hash when confirmation is delayed and never re-sends", async () => {
    let down = true;
    const t = setup();
    t.setAllowance(ORBT(100));
    const baseWait = t.env.waitForReceipt;
    t.env.waitForReceipt = async (hash) => {
      if (down && hash === H2) throw new Error("timeout");
      return baseWait(hash);
    };
    await expectCode(createBountyFlow(input(), t.env, t.cache), "unconfirmed");
    expect(t.cache.pending?.hash).toBe(H2);
    down = false;
    await createBountyFlow(input(), t.env, t.cache);
    expect(t.calls.submits).toEqual(["createBounty"]);
  });

  it("refuses success if the event is foreign or the escrowed amount differs", async () => {
    const t = setup({ readBounty: async () => bountyRecord({ reward: ORBT(1) }) });
    t.setAllowance(ORBT(100));
    await expectCode(createBountyFlow(input(), t.env, t.cache), "unknown");

    const foreign = setup({
      waitForReceipt: async () => ({ status: "success", blockNumber: BigInt(9), logs: [log("BountyCreated", { bountyId: BigInt(1), creator: ALICE, reward: ORBT(100), metadataURI: META }, OTHER)] }),
    });
    foreign.setAllowance(ORBT(100));
    await expectCode(createBountyFlow(input(), foreign.env, foreign.cache), "reverted");
  });

  it("blocks wrong network and account switches", async () => {
    const wrong = setup({ getCurrent: () => ({ account: ALICE, chainId: 1 }) });
    await expectCode(createBountyFlow(input(), wrong.env, wrong.cache), "wrong_network");
    const switched = setup({ getCurrent: () => ({ account: BOB, chainId: 43113 }) });
    await expectCode(createBountyFlow(input(), switched.env, switched.cache), "account_changed");
  });
});

describe("submission and settlement workflows", () => {
  it("submits a solution and verifies the recorded submission", async () => {
    const t = setup();
    const result = await submitSolutionFlow({ bountyId: BigInt(1), text: "Here is my design", links: ["https://figma.com/x"], attachments: [attachment("a")] }, t.env, t.cache);
    expect(result.submissionId).toBe(BigInt(3));
    expect(t.calls.submits).toEqual(["submitSolution"]);
  });

  it("allows image-only submissions and maps contract rejections", async () => {
    const t = setup();
    await submitSolutionFlow({ bountyId: BigInt(1), text: "", links: [], attachments: [attachment("a")] }, t.env, t.cache);
    const dup = setup({ simulate: async () => Promise.reject(new Error('reverted with custom error "AlreadySubmitted(4)"')) });
    await expectCode(submitSolutionFlow({ bountyId: BigInt(1), text: "x", links: [], attachments: [] }, dup.env, dup.cache), "not_allowed");
    const late = setup({ simulate: async () => Promise.reject(new Error("SubmissionsClosed(1)")) });
    await expectCode(submitSolutionFlow({ bountyId: BigInt(1), text: "x", links: [], attachments: [] }, late.env, late.cache), "not_allowed");
    const empty = setup();
    await expectCode(submitSolutionFlow({ bountyId: BigInt(1), text: " ", links: [], attachments: [] }, empty.env, empty.cache), "invalid");
  });

  it("selects a winner and verifies the completed bounty", async () => {
    const t = setup();
    const result = await settleBountyFlow({ action: "select", bountyId: BigInt(1), submissionId: BigInt(3) }, t.env, t.cache);
    expect(result.bounty.status).toBe("completed");
    expect(result.bounty.winningSubmissionId).toBe(BigInt(3));
    expect(t.calls.submits).toEqual(["selectWinner"]);
  });

  it("refunds an expired bounty and maps early/late settlement errors", async () => {
    const t = setup();
    const result = await settleBountyFlow({ action: "refund", bountyId: BigInt(1) }, t.env, t.cache);
    expect(result.bounty.status).toBe("refunded");
    const early = setup({ simulate: async () => Promise.reject(new Error("SettlementPeriodActive(1)")) });
    await expectCode(settleBountyFlow({ action: "refund", bountyId: BigInt(1) }, early.env, early.cache), "not_allowed");
    const late = setup({ simulate: async () => Promise.reject(new Error("SettlementPeriodEnded(1)")) });
    await expectCode(settleBountyFlow({ action: "select", bountyId: BigInt(1), submissionId: BigInt(3) }, late.env, late.cache), "not_allowed");
  });

  it("reports a reverted settlement", async () => {
    const t = setup({ waitForReceipt: async () => ({ status: "reverted", blockNumber: BigInt(9), logs: [] }) });
    await expectCode(settleBountyFlow({ action: "select", bountyId: BigInt(1), submissionId: BigInt(3) }, t.env, t.cache), "reverted");
    expect(t.cache.pending).toBeNull();
  });
});
