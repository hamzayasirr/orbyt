import type { OnChainBounty } from "@/types/bounty";
import type { OnChainPost } from "@/types/post";

/**
 * Global feed aggregation over PostRegistry + BountyEscrow (no indexer).
 *
 * - A session captures each contract's count once (`top` IDs). New content
 *   published later never shifts pages; a refresh starts a new session.
 * - Each source has its own descending ID cursor. Records are read by ID in
 *   bounded chunks (IDs are sequential and creation order = time order).
 * - Pages are built by a k-way merge on (createdAt desc, kind, id desc);
 *   fetched-but-unconsumed records stay buffered for the next page, so nothing
 *   is skipped or duplicated across pages.
 * - Hidden posts are dropped. A failing source is reported and skipped while
 *   the other source keeps working.
 */

export type FeedKind = "post" | "bounty";
export type FeedFilter = "all" | "posts" | "bounties";

export type FeedItem =
  | { kind: "post"; key: string; id: bigint; createdAt: number; post: OnChainPost }
  | { kind: "bounty"; key: string; id: bigint; createdAt: number; bounty: OnChainBounty };

export interface FeedSourceState {
  /** Next (highest) ID not yet fetched; 0 = nothing left to fetch. */
  cursor: bigint;
  /** Fetched, not yet shown (newest first). */
  buffer: FeedItem[];
  /** Fetch failed this session; source skipped. */
  failed: boolean;
}

export interface FeedSession {
  /** IDs captured at session start (null = source disabled/unavailable). */
  posts: FeedSourceState | null;
  bounties: FeedSourceState | null;
}

export interface FeedSources {
  /** Reads posts with IDs [fromId, fromId-1, …] down to max(1, fromId-count+1), newest first. */
  readPosts?: (fromId: bigint, count: number) => Promise<OnChainPost[]>;
  readBounties?: (fromId: bigint, count: number) => Promise<OnChainBounty[]>;
}

export interface FeedPage {
  items: FeedItem[];
  next: FeedSession;
  /** Sources that failed while building this page. */
  failed: FeedKind[];
  done: boolean;
}

export function postItem(post: OnChainPost): FeedItem {
  return { kind: "post", key: `post:${post.id}`, id: post.id, createdAt: post.createdAt, post };
}

export function bountyItem(bounty: OnChainBounty): FeedItem {
  return { kind: "bounty", key: `bounty:${bounty.id}`, id: bounty.id, createdAt: bounty.createdAt, bounty };
}

/** Deterministic order: newer first; same second → bounty before post; then higher ID first. */
export function compareFeedItems(a: FeedItem, b: FeedItem): number {
  if (a.createdAt !== b.createdAt) return b.createdAt - a.createdAt;
  if (a.kind !== b.kind) return a.kind === "bounty" ? -1 : 1;
  return a.id === b.id ? 0 : a.id > b.id ? -1 : 1;
}

/** Starts a session from captured counts (null count = source not used). */
export function startSession(postCount: bigint | null, bountyCount: bigint | null, filter: FeedFilter): FeedSession {
  const source = (count: bigint | null): FeedSourceState | null => (count === null ? null : { cursor: count, buffer: [], failed: false });
  return {
    posts: filter === "bounties" ? null : source(postCount),
    bounties: filter === "posts" ? null : source(bountyCount),
  };
}

function exhausted(state: FeedSourceState | null): boolean {
  return !state || state.failed || (state.buffer.length === 0 && state.cursor <= BigInt(0));
}

async function refill(state: FeedSourceState, kind: FeedKind, sources: FeedSources, chunk: number): Promise<FeedSourceState> {
  // Keep reading chunks until something visible arrives or the source ends
  // (a chunk of only hidden posts must not end the feed).
  let next = { ...state, buffer: [...state.buffer] };
  while (next.buffer.length === 0 && next.cursor > BigInt(0)) {
    const from = next.cursor;
    const count = Number(from < BigInt(chunk) ? from : BigInt(chunk));
    if (kind === "post") {
      const rows = await sources.readPosts!(from, count);
      next.buffer.push(...rows.filter((post) => !post.hidden).map(postItem));
    } else {
      const rows = await sources.readBounties!(from, count);
      next.buffer.push(...rows.map(bountyItem));
    }
    next.cursor = from - BigInt(count);
    next = { ...next, buffer: next.buffer.sort(compareFeedItems) };
  }
  return next;
}

/** Builds the next page of `size` items from the session. */
export async function nextFeedPage(session: FeedSession, sources: FeedSources, size: number, chunk = size): Promise<FeedPage> {
  let posts = session.posts ? { ...session.posts, buffer: [...session.posts.buffer] } : null;
  let bounties = session.bounties ? { ...session.bounties, buffer: [...session.bounties.buffer] } : null;
  const failed: FeedKind[] = [];
  const items: FeedItem[] = [];

  while (items.length < size) {
    // Every live source needs a buffered head to compare.
    if (posts && !posts.failed && posts.buffer.length === 0 && posts.cursor > BigInt(0)) {
      try {
        posts = await refill(posts, "post", sources, chunk);
      } catch {
        posts = { ...posts, failed: true };
        failed.push("post");
      }
    }
    if (bounties && !bounties.failed && bounties.buffer.length === 0 && bounties.cursor > BigInt(0)) {
      try {
        bounties = await refill(bounties, "bounty", sources, chunk);
      } catch {
        bounties = { ...bounties, failed: true };
        failed.push("bounty");
      }
    }
    const heads = [posts && !posts.failed ? posts.buffer[0] : undefined, bounties && !bounties.failed ? bounties.buffer[0] : undefined].filter(
      (item): item is FeedItem => Boolean(item)
    );
    if (heads.length === 0) break;
    const pick = heads.sort(compareFeedItems)[0];
    items.push(pick);
    if (pick.kind === "post") posts!.buffer.shift();
    else bounties!.buffer.shift();
  }

  const next = { posts, bounties };
  return { items, next, failed, done: exhausted(posts) && exhausted(bounties) };
}
