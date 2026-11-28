import { CID } from "multiformats/cid";

/**
 * Canonical IPFS references. On-chain/metadata records always use
 * `ipfs://<cid>` (optionally `/<path>`), never a gateway-specific URL.
 * CIDs are parsed with `multiformats` (CIDv0 + CIDv1), not by prefix checks.
 */
export interface ParsedIpfsUri {
  /** Normalized CID string (CIDv1 base32 stays as-is; CIDv0 stays base58btc). */
  cid: string;
  /** Optional sub-path, without leading slash, limited to safe characters. */
  path: string;
  /** Canonical `ipfs://cid[/path]`. */
  uri: string;
}

const SAFE_PATH = /^[A-Za-z0-9._\-/]*$/;
const MAX_URI_LENGTH = 256; // matches SocialRegistry.MAX_METADATA_URI_LENGTH

/** Returns the CID string if `value` is a valid CIDv0/CIDv1, else null. */
export function parseCid(value: string): string | null {
  try {
    return CID.parse(value.trim()).toString();
  } catch {
    return null;
  }
}

export function isValidCid(value: string): boolean {
  return parseCid(value) !== null;
}

/** Parses `ipfs://<cid>[/path]`. Returns null for anything else (incl. http URLs). */
export function parseIpfsUri(value: unknown): ParsedIpfsUri | null {
  if (typeof value !== "string" || value.length > MAX_URI_LENGTH) return null;
  if (!value.startsWith("ipfs://")) return null;
  const rest = value.slice("ipfs://".length);
  const slash = rest.indexOf("/");
  const cidPart = slash === -1 ? rest : rest.slice(0, slash);
  const path = slash === -1 ? "" : rest.slice(slash + 1);
  if (path.includes("..") || !SAFE_PATH.test(path)) return null;
  const cid = parseCid(cidPart);
  if (!cid) return null;
  const uri = path ? `ipfs://${cid}/${path}` : `ipfs://${cid}`;
  return { cid, path, uri };
}

export function toIpfsUri(cid: string): string {
  const parsed = parseCid(cid);
  if (!parsed) throw new Error("Invalid CID");
  return `ipfs://${parsed}`;
}
