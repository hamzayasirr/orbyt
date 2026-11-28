import { parseEventLogs, type Log, type PublicClient } from "viem";
import { POST_REGISTRY } from "@/config/posts";
import { findEventTxByTimestamp } from "@/lib/blockchain/findEventTx";
import type { OnChainPost } from "@/types/post";

type RawPost = {
  id: bigint;
  author: `0x${string}`;
  metadataURI: string;
  createdAt: bigint | number;
  updatedAt: bigint | number;
  hidden: boolean;
};

export function toOnChainPost(raw: RawPost): OnChainPost {
  return {
    id: raw.id,
    author: raw.author,
    metadataURI: raw.metadataURI,
    createdAt: Number(raw.createdAt),
    updatedAt: Number(raw.updatedAt),
    hidden: raw.hidden,
  };
}

/**
 * Finds the PostCreated event for this publication in a receipt. Only logs
 * emitted by the configured registry, by `author`, for `metadataURI` count.
 * Returns the post ID or null.
 */
export function extractCreatedPostId(
  logs: readonly Log[],
  registry: `0x${string}`,
  author: `0x${string}`,
  metadataURI: string
): bigint | null {
  const fromRegistry = logs.filter((log) => log.address?.toLowerCase() === registry.toLowerCase());
  const events = parseEventLogs({ abi: POST_REGISTRY.abi, eventName: "PostCreated", logs: fromRegistry, strict: true });
  const match = events.find(
    (event) => event.args.author.toLowerCase() === author.toLowerCase() && event.args.metadataURI === metadataURI
  );
  return match ? match.args.postId : null;
}

/**
 * Locates the transaction that created `postId` without an indexer (bounded
 * block search around the post's timestamp, then getLogs filtered by the
 * indexed post ID). Returns null if it can't be found within the bounds.
 */
export async function findPostCreationTx(
  client: Pick<PublicClient, "getBlock" | "getLogs">,
  registry: `0x${string}`,
  postId: bigint,
  createdAt: number,
  options: { deployBlock?: bigint | null; maxRange?: bigint } = {}
): Promise<`0x${string}` | null> {
  const event = POST_REGISTRY.abi.find((item) => item.type === "event" && item.name === "PostCreated");
  return findEventTxByTimestamp(
    client,
    createdAt,
    (fromBlock, toBlock) =>
      client.getLogs({
        address: registry,
        event: event as Extract<(typeof POST_REGISTRY.abi)[number], { type: "event"; name: "PostCreated" }>,
        args: { postId },
        fromBlock,
        toBlock,
      }),
    { fromBlock: options.deployBlock, maxRange: options.maxRange }
  );
}
