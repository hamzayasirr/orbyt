import { formatUnits, getAddress, isAddress, parseUnits, zeroAddress } from "viem";
import { ORBYT_TOKEN } from "@/config/token";

export type AmountParseResult =
  | { ok: true; value: bigint }
  | { ok: false; error: string | null };

const AMOUNT_PATTERN = /^(\d+(\.\d*)?|\.\d+)$/;

/**
 * Parses a user-entered decimal string into exact base units (bigint).
 * No floating point is used. `error: null` means "empty, nothing to show yet".
 */
export function parseTokenAmount(
  input: string,
  decimals: number = ORBYT_TOKEN.decimals,
  available?: bigint
): AmountParseResult {
  const value = input.trim();
  if (value === "") return { ok: false, error: null };
  if (!AMOUNT_PATTERN.test(value)) return { ok: false, error: "Enter a valid number." };

  const fraction = value.split(".")[1] ?? "";
  if (fraction.length > decimals) {
    return { ok: false, error: `Use at most ${decimals} decimal places.` };
  }

  const normalized = value.endsWith(".") ? value.slice(0, -1) : value;
  const parsed = parseUnits(normalized.startsWith(".") ? `0${normalized}` : normalized, decimals);
  if (parsed <= BigInt(0)) return { ok: false, error: "Amount must be greater than 0." };
  if (available !== undefined && parsed > available) {
    return { ok: false, error: "Amount exceeds your available balance." };
  }
  return { ok: true, value: parsed };
}

export type RecipientParseResult =
  | { ok: true; address: `0x${string}` }
  | { ok: false; error: string | null };

/** Validates an EVM recipient (checksum-aware), rejecting zero and the token contract. */
export function parseRecipient(input: string): RecipientParseResult {
  const value = input.trim();
  if (value === "") return { ok: false, error: null };
  if (!isAddress(value)) {
    return { ok: false, error: "Enter a valid 0x wallet address (check the checksum)." };
  }
  const address = getAddress(value);
  if (address === zeroAddress) return { ok: false, error: "The zero address can't receive tokens." };
  if (ORBYT_TOKEN.address && address.toLowerCase() === ORBYT_TOKEN.address.toLowerCase()) {
    return {
      ok: false,
      error: "That's the token contract address, not a wallet. Tokens sent there are lost.",
    };
  }
  return { ok: true, address };
}

/** Exact decimal string for a "Max" button (no rounding). */
export function toExactDecimalString(value: bigint, decimals: number = ORBYT_TOKEN.decimals): string {
  return formatUnits(value, decimals);
}
