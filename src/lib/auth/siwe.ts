import { getAddress, isAddress } from "viem";
import { generateSiweNonce, parseSiweMessage } from "viem/siwe";
import type { KvStore } from "@/lib/server/kv";

/**
 * Sign-In with Ethereum (EIP-4361) core logic, independent of Next.js so it
 * can be unit-tested. Signing is gasless (personal_sign), never a transaction.
 */
export const NONCE_TTL_SECONDS = 5 * 60;
export const MAX_MESSAGE_LIFETIME_MS = 10 * 60 * 1000;
export const CLOCK_SKEW_MS = 2 * 60 * 1000;
export const SIWE_STATEMENT = "Sign in to ORBYT. This request will not trigger a blockchain transaction or cost any gas.";

const nonceKey = (nonce: string) => `auth:nonce:${nonce}`;

/** Server-generated, cryptographically random, single-use, short-lived nonce. */
export async function issueNonce(kv: KvStore): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const nonce = generateSiweNonce();
    if (await kv.setIfAbsent(nonceKey(nonce), "1", NONCE_TTL_SECONDS)) return nonce;
  }
  throw new Error("Could not issue nonce");
}

export interface SiweExpectations {
  /** Expected `domain` (host[:port]) of the ORBYT app. */
  domain: string;
  /** Expected origin; the message `uri` must be on this origin. */
  origin: string;
  chainId: number;
}

export type SiweFailure =
  | "malformed"
  | "domain_mismatch"
  | "uri_mismatch"
  | "chain_mismatch"
  | "expired"
  | "not_yet_valid"
  | "bad_timestamps"
  | "invalid_signature"
  | "nonce_invalid";

export type SiweVerifyResult = { ok: true; address: `0x${string}` } | { ok: false; reason: SiweFailure };

export type SignatureVerifier = (args: {
  address: `0x${string}`;
  message: string;
  signature: `0x${string}`;
}) => Promise<boolean>;

/**
 * Verifies a signed SIWE message: structure, domain, URI origin, chain id,
 * issuedAt/expiration window, signature, then atomically consumes the nonce
 * (GETDEL) so it can never be replayed.
 */
export async function verifySiwe(params: {
  kv: KvStore;
  message: string;
  signature: string;
  expected: SiweExpectations;
  verifySignature: SignatureVerifier;
  now?: Date;
}): Promise<SiweVerifyResult> {
  const { kv, message, signature, expected, verifySignature } = params;
  const now = params.now ?? new Date();

  if (typeof message !== "string" || message.length > 2000 || !/^0x[0-9a-fA-F]+$/.test(signature ?? "")) {
    return { ok: false, reason: "malformed" };
  }
  const fields = parseSiweMessage(message);
  if (!fields.address || !isAddress(fields.address) || !fields.nonce || !fields.domain || !fields.uri || fields.version !== "1") {
    return { ok: false, reason: "malformed" };
  }
  if (fields.domain !== expected.domain) return { ok: false, reason: "domain_mismatch" };
  try {
    if (new URL(fields.uri).origin !== expected.origin) return { ok: false, reason: "uri_mismatch" };
  } catch {
    return { ok: false, reason: "uri_mismatch" };
  }
  if (fields.chainId !== expected.chainId) return { ok: false, reason: "chain_mismatch" };

  const issuedAt = fields.issuedAt?.getTime();
  const expiresAt = fields.expirationTime?.getTime();
  if (!issuedAt || !expiresAt || Number.isNaN(issuedAt) || Number.isNaN(expiresAt)) {
    return { ok: false, reason: "bad_timestamps" };
  }
  if (expiresAt - issuedAt > MAX_MESSAGE_LIFETIME_MS || expiresAt <= issuedAt) return { ok: false, reason: "bad_timestamps" };
  if (issuedAt > now.getTime() + CLOCK_SKEW_MS) return { ok: false, reason: "not_yet_valid" };
  if (fields.notBefore && fields.notBefore.getTime() > now.getTime() + CLOCK_SKEW_MS) return { ok: false, reason: "not_yet_valid" };
  if (expiresAt <= now.getTime()) return { ok: false, reason: "expired" };

  const address = getAddress(fields.address);
  const validSignature = await verifySignature({ address, message, signature: signature as `0x${string}` }).catch(() => false);
  if (!validSignature) return { ok: false, reason: "invalid_signature" };

  // Single use: only the first successful GETDEL wins, even across instances.
  const consumed = await kv.getDel(nonceKey(fields.nonce));
  if (consumed !== "1") return { ok: false, reason: "nonce_invalid" };

  return { ok: true, address };
}

export const SIWE_FAILURE_MESSAGE: Record<SiweFailure, string> = {
  malformed: "The sign-in request was invalid.",
  domain_mismatch: "This sign-in request was created for a different site.",
  uri_mismatch: "This sign-in request was created for a different site.",
  chain_mismatch: "Sign in on Avalanche Fuji.",
  expired: "The sign-in request expired. Please try again.",
  not_yet_valid: "Your device clock looks wrong. Please try again.",
  bad_timestamps: "The sign-in request was invalid.",
  invalid_signature: "The signature didn't match your wallet.",
  nonce_invalid: "This sign-in request was already used or expired. Please try again.",
};
