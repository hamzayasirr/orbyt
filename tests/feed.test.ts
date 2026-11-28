import { describe, expect, it } from "vitest";
import { compareFeedItems, nextFeedPage, postItem, bountyItem, startSession, type FeedSession, type FeedSources, type FeedItem, type FeedFilter } from "@/lib/feed/pager";
import type { OnChainBounty } from "@/types/bounty";
import type { OnChainPost } from "@/types/post";

const A = "0x1111111111111111111111111111111111111111" as const;
const B = "0x2222222222222222222222222222222222222222" as const;

function post(id: number, createdAt: number, hidden = false, author: `0x${string}` = A): OnChainPost {
  return { id: BigInt(id), author, metadataURI: `ipfs://p${id}`, createdAt, updatedAt: 0, hidden };
}
function bounty(id: number, createdAt: number, creator: `0x${string}` = B): OnChainBounty {
  return {
    id: BigInt(id),
    creator,
    metadataURI: `ipfs://b${id}`,
    reward: BigInt(10),
    createdAt,
    submissionDeadline: createdAt + 100,
    settlementDeadline: createdAt + 200,
    settledAt: 0,
    status: "open",
    winningSubmissionId: BigInt(0),
    submissionCount: 0,
  };
}

/** Mock contracts: records by ID (1-based), with read counters. */
function sources(posts: OnChainPost[], bounties: OnChainBounty[], opts: { failBounties?: boolean } = {}) {
  const stats = { postReads: 0, bountyReads: 0, maxBatch: 0 };
  const range = <T extends { id: bigint }>(rows: T[], fromId: bigint, count: number) => {
    stats.maxBatch = Math.max(stats.maxBatch, count);
    const out: T[] = [];
    for (let i = 0; i < count; i += 1) {
      const id = fromId - BigInt(i);
      if (id < BigInt(1)) break;
      out.push(rows[Number(id) - 1]);
    }
    return out;
  };
  const s: FeedSources = {
    readPosts: async (fromId, count) => {
      stats.postReads += 1;
      return range(posts, fromId, count);
    },
    readBounties: async (fromId, count) => {
      stats.bountyReads += 1;
      if (opts.failBounties) throw new Error("rpc down");
      return range(bounties, fromId, count);
    },
  };
  return { s, stats };
}

async function readAll(session: FeedSession, s: FeedSources, size: number) {
  const pages: FeedItem[][] = [];
  let current: FeedSession | null = session;
  for (let i = 0; current && i < 50; i += 1) {
    const page = await nextFeedPage(current, s, size);
    pages.push(page.items);
    current = page.done ? null : page.next;
  }
  return pages;
}

// Interleaved timeline: posts every 10 s, bounties every 25 s, from two authors.
const POSTS = Array.from({ length: 23 }, (_, i) => post(i + 1, 1000 + i * 10, (i + 1) % 7 === 0, i % 2 ? A : B));
const BOUNTIES = Array.from({ length: 9 }, (_, i) => bounty(i + 1, 1003 + i * 25, i % 2 ? B : A));

describe("global feed pagination", () => {
  it("merges posts and bounties newest-first with deterministic ties", () => {
    const items = [postItem(post(1, 50)), bountyItem(bounty(1, 50)), postItem(post(2, 50)), postItem(post(3, 60))];
    expect(items.sort(compareFeedItems).map((i) => i.key)).toEqual(["post:3", "bounty:1", "post:2", "post:1"]);
  });

  it("pages across both sources without duplicates, gaps or misordering, and skips hidden posts", async () => {
    const { s } = sources(POSTS, BOUNTIES);
    const pages = await readAll(startSession(BigInt(POSTS.length), BigInt(BOUNTIES.length), "all"), s, 5);
    const flat = pages.flat();
    const keys = flat.map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length); // no duplicates
    const expected = [...POSTS.filter((p) => !p.hidden).map(postItem), ...BOUNTIES.map(bountyItem)].sort(compareFeedItems).map((i) => i.key);
    expect(keys).toEqual(expected); // exact global order, nothing missing
    expect(keys.some((k) => k === "post:7" || k === "post:14" || k === "post:21")).toBe(false); // hidden excluded
    expect(pages.slice(0, -1).every((page) => page.length === 5)).toBe(true); // full pages until the end
    expect(new Set(flat.map((i) => (i.kind === "post" ? i.post.author : i.bounty.creator))).size).toBe(2); // multiple authors
  });

  it("supports the Posts and Bounties tabs independently", async () => {
    for (const [filter, kind] of [["posts", "post"], ["bounties", "bounty"]] as Array<[FeedFilter, string]>) {
      const { s } = sources(POSTS, BOUNTIES);
      const flat = (await readAll(startSession(BigInt(POSTS.length), BigInt(BOUNTIES.length), filter), s, 4)).flat();
      expect(flat.every((i) => i.kind === kind)).toBe(true);
      expect(flat.length).toBe(kind === "post" ? POSTS.filter((p) => !p.hidden).length : BOUNTIES.length);
    }
  });

  it("does not end the feed when a whole chunk is hidden posts", async () => {
    const rows = Array.from({ length: 10 }, (_, i) => post(i + 1, 100 + i, i >= 2)); // only #1 and #2 visible
    const { s } = sources(rows, []);
    const flat = (await readAll(startSession(BigInt(10), null, "posts"), s, 3)).flat();
    expect(flat.map((i) => i.key)).toEqual(["post:2", "post:1"]);
  });

  it("keeps a stable snapshot: content published after the session starts doesn't shift pages", async () => {
    const posts = POSTS.slice(0, 10);
    const { s } = sources(posts, []);
    const session = startSession(BigInt(10), null, "posts");
    const first = await nextFeedPage(session, s, 4);
    posts.push(post(11, 99_999)); // new post lands mid-session
    const rest = await readAll(first.next, s, 4);
    const keys = [...first.items, ...rest.flat()].map((i) => i.key);
    expect(keys).not.toContain("post:11");
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("keeps showing posts when bounties fail and reports the failed source", async () => {
    const { s } = sources(POSTS, BOUNTIES, { failBounties: true });
    const page = await nextFeedPage(startSession(BigInt(POSTS.length), BigInt(BOUNTIES.length), "all"), s, 5);
    expect(page.items).toHaveLength(5);
    expect(page.items.every((i) => i.kind === "post")).toBe(true);
    expect(page.failed).toEqual(["bounty"]);
  });

  it("uses bounded reads (never the whole history for the first page)", async () => {
    const many = Array.from({ length: 500 }, (_, i) => post(i + 1, i));
    const { s, stats } = sources(many, []);
    await nextFeedPage(startSession(BigInt(500), null, "all"), s, 12);
    expect(stats.postReads).toBe(1);
    expect(stats.maxBatch).toBe(12);
  });

  it("handles empty and unconfigured sources", async () => {
    const { s } = sources([], []);
    const page = await nextFeedPage(startSession(BigInt(0), null, "all"), s, 10);
    expect(page.items).toEqual([]);
    expect(page.done).toBe(true);
  });
});
