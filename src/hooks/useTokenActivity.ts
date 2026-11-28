"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { parseAbiItem, type Log } from "viem";
import { useConnection, usePublicClient } from "wagmi";
import { ORBYT_TOKEN } from "@/config/token";

/**
 * The public Fuji RPC rejects eth_getLogs ranges above 100 blocks (verified:
 * "exceeds the maximum of 100 blocks"). A custom RPC with a larger limit can
 * raise this via NEXT_PUBLIC_FUJI_LOGS_BLOCK_RANGE.
 */
const CHUNK_SIZE = BigInt(
  /^\d+$/.test(process.env.NEXT_PUBLIC_FUJI_LOGS_BLOCK_RANGE ?? "")
    ? (process.env.NEXT_PUBLIC_FUJI_LOGS_BLOCK_RANGE as string)
    : "100"
);
/** Chunks per page, fetched a few at a time to stay gentle on the RPC. */
const CHUNKS_PER_PAGE = 12;
const CONCURRENCY = 4;
const MAX_TIMESTAMP_LOOKUPS = 25;

const transferEvent = parseAbiItem(
  "event Transfer(address indexed from, address indexed to, uint256 value)"
);

export interface TokenActivityItem {
  id: string;
  direction: "in" | "out" | "self";
  counterparty: `0x${string}`;
  amount: bigint;
  hash: `0x${string}`;
  blockNumber: bigint;
  timestamp?: number;
}

interface ActivityPage {
  items: TokenActivityItem[];
  fromBlock: bigint;
  toBlock: bigint;
  reachedStart: boolean;
}

type TransferLog = Log<bigint, number, false, typeof transferEvent, true>;

/**
 * Recent ORBT Transfer events for the connected account, read directly from
 * the token contract in bounded block ranges (newest first, paginated).
 * This is "recent activity", not a guaranteed complete history.
 */
export function useTokenActivity(enabled: boolean) {
  const { address } = useConnection();
  const client = usePublicClient({ chainId: ORBYT_TOKEN.chainId });

  return useInfiniteQuery({
    queryKey: ["orbt-activity", ORBYT_TOKEN.address, address],
    enabled: enabled && Boolean(address && client && ORBYT_TOKEN.address),
    staleTime: 30_000,
    initialPageParam: null as bigint | null,
    getNextPageParam: (last: ActivityPage) =>
      last.reachedStart ? undefined : last.fromBlock - BigInt(1),
    queryFn: async ({ pageParam }): Promise<ActivityPage> => {
      if (!client || !address || !ORBYT_TOKEN.address) {
        return { items: [], fromBlock: BigInt(0), toBlock: BigInt(0), reachedStart: true };
      }
      const token = ORBYT_TOKEN.address;
      const floor = ORBYT_TOKEN.deployBlock ?? BigInt(0);
      const pageTop = pageParam ?? (await client.getBlockNumber());
      const logs: TransferLog[] = [];

      // Build bounded [from, to] ranges walking backwards, never below `floor`.
      const ranges: Array<[bigint, bigint]> = [];
      let cursor = pageTop;
      for (let i = 0; i < CHUNKS_PER_PAGE && cursor >= floor; i += 1) {
        let start = cursor - CHUNK_SIZE + BigInt(1);
        if (start < floor) start = floor;
        ranges.push([start, cursor]);
        if (start === floor) break;
        cursor = start - BigInt(1);
      }
      const fromBlock = ranges.length ? ranges[ranges.length - 1][0] : pageTop;

      for (let i = 0; i < ranges.length; i += CONCURRENCY) {
        const batch = ranges.slice(i, i + CONCURRENCY);
        const results = await Promise.all(
          batch.flatMap(([start, end]) => [
            client.getLogs({ address: token, event: transferEvent, args: { from: address }, fromBlock: start, toBlock: end }),
            client.getLogs({ address: token, event: transferEvent, args: { to: address }, fromBlock: start, toBlock: end }),
          ])
        );
        for (const result of results) logs.push(...(result as TransferLog[]));
      }

      // De-duplicate self-transfers that match both filters.
      const unique = new Map<string, TransferLog>();
      for (const log of logs) unique.set(`${log.transactionHash}-${log.logIndex}`, log);

      const lower = address.toLowerCase();
      const items: TokenActivityItem[] = [...unique.values()]
        .map((log) => {
          const from = log.args.from.toLowerCase();
          const to = log.args.to.toLowerCase();
          const direction: TokenActivityItem["direction"] =
            from === lower && to === lower ? "self" : from === lower ? "out" : "in";
          return {
            id: `${log.transactionHash}-${log.logIndex}`,
            direction,
            counterparty: direction === "in" ? log.args.from : log.args.to,
            amount: log.args.value,
            hash: log.transactionHash,
            blockNumber: log.blockNumber,
          };
        })
        .sort((a, b) => (a.blockNumber === b.blockNumber ? 0 : a.blockNumber > b.blockNumber ? -1 : 1));

      const blocks = [...new Set(items.map((item) => item.blockNumber))].slice(0, MAX_TIMESTAMP_LOOKUPS);
      const timestamps = new Map<bigint, number>();
      await Promise.all(
        blocks.map(async (blockNumber) => {
          try {
            const block = await client.getBlock({ blockNumber });
            timestamps.set(blockNumber, Number(block.timestamp));
          } catch {
            // Timestamp is optional; leave undefined on RPC failure.
          }
        })
      );
      for (const item of items) item.timestamp = timestamps.get(item.blockNumber);

      return { items, fromBlock, toBlock: pageTop, reachedStart: fromBlock <= floor };
    },
  });
}
