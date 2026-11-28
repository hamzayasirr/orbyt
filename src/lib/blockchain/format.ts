import { formatUnits, getAddress, isAddress } from "viem";

/** EIP-55 checksummed address, or the input unchanged if it is not an address. */
export function toChecksumAddress(address: string): string {
  return isAddress(address, { strict: false }) ? getAddress(address) : address;
}

/** 0x71C7...9A42 style shortening (display only; never used as identity). */
export function shortenAddress(address: string, lead = 6, tail = 4): string {
  const value = toChecksumAddress(address);
  if (value.length <= lead + tail + 3) return value;
  return `${value.slice(0, lead)}...${value.slice(-tail)}`;
}

/**
 * Formats an 18-decimal bigint balance for display using string math only
 * (no floating point). Truncates (never rounds up) to `maxFractionDigits`.
 */
export function formatTokenAmount(
  value: bigint,
  decimals = 18,
  maxFractionDigits = 4
): string {
  const full = formatUnits(value, decimals); // exact decimal string
  const [whole, fraction = ""] = full.split(".");
  const wholeFormatted = BigInt(whole).toLocaleString("en-US");
  const trimmed = fraction.slice(0, maxFractionDigits).replace(/0+$/, "");

  if (value > BigInt(0) && whole === "0" && trimmed === "") {
    return `<0.${"0".repeat(Math.max(maxFractionDigits - 1, 0))}1`;
  }
  return trimmed ? `${wholeFormatted}.${trimmed}` : wholeFormatted;
}
