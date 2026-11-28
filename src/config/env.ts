/** Parsers for public on-chain configuration values from NEXT_PUBLIC_* env vars. */
export type HexAddress = `0x${string}`;
export type HexHash = `0x${string}`;

export function parseAddressEnv(value: string | undefined): HexAddress | null {
  const trimmed = value?.trim();
  return trimmed && /^0x[a-fA-F0-9]{40}$/.test(trimmed) ? (trimmed as HexAddress) : null;
}

export function parseHashEnv(value: string | undefined): HexHash | null {
  const trimmed = value?.trim();
  return trimmed && /^0x[a-fA-F0-9]{64}$/.test(trimmed) ? (trimmed as HexHash) : null;
}

export function parseBlockEnv(value: string | undefined): bigint | null {
  const trimmed = value?.trim();
  return trimmed && /^\d+$/.test(trimmed) ? BigInt(trimmed) : null;
}
