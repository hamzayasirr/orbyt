import type { PublicClient } from "viem";

type BlockPoint = { number: bigint; timestamp: bigint };

/**
 * Locates the transaction that emitted an event at a known block timestamp,
 * without an indexer and with a bounded number of RPC calls: interpolation
 * search for the block window (≤ 10 getBlock calls), then `getLogsInRange`
 * over ≤ maxRange blocks in 100-block chunks (the Fuji public RPC limit).
 * Returns null if not found within those bounds.
 */
export async function findEventTxByTimestamp(
  client: Pick<PublicClient, "getBlock">,
  timestamp: number,
  getLogsInRange: (fromBlock: bigint, toBlock: bigint) => Promise<Array<{ transactionHash: `0x${string}` | null }>>,
  options: { fromBlock?: bigint | null; maxRange?: bigint } = {}
): Promise<`0x${string}` | null> {
  const target = BigInt(timestamp);
  const maxRange = options.maxRange ?? BigInt(300);
  const latest = await client.getBlock({ blockTag: "latest" });
  let hi: BlockPoint = { number: latest.number, timestamp: latest.timestamp };
  let lo: BlockPoint;
  if (options.fromBlock !== undefined && options.fromBlock !== null && options.fromBlock < hi.number) {
    const start = await client.getBlock({ blockNumber: options.fromBlock });
    lo = { number: start.number, timestamp: start.timestamp };
  } else {
    lo = { number: BigInt(0), timestamp: BigInt(0) };
  }
  if (target < lo.timestamp || target > hi.timestamp) return null;

  for (let i = 0; i < 10 && hi.number - lo.number > maxRange; i += 1) {
    const span = hi.timestamp - lo.timestamp;
    let guess =
      span > BigInt(0) ? lo.number + ((target - lo.timestamp) * (hi.number - lo.number)) / span : (lo.number + hi.number) / BigInt(2);
    if (i % 2 === 1) guess = (guess + (lo.number + hi.number) / BigInt(2)) / BigInt(2);
    if (guess <= lo.number) guess = lo.number + BigInt(1);
    if (guess >= hi.number) guess = hi.number - BigInt(1);
    const block = await client.getBlock({ blockNumber: guess });
    if (block.timestamp < target) lo = { number: block.number, timestamp: block.timestamp };
    else hi = { number: block.number, timestamp: block.timestamp };
  }
  if (hi.number - lo.number > maxRange) return null;

  const step = BigInt(100);
  for (let from = lo.number; from <= hi.number; from += step) {
    const to = from + step - BigInt(1) < hi.number ? from + step - BigInt(1) : hi.number;
    const hit = (await getLogsInRange(from, to)).find((log) => log.transactionHash);
    if (hit?.transactionHash) return hit.transactionHash;
  }
  return null;
}
