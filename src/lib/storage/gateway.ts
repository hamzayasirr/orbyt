import { parseIpfsUri, type ParsedIpfsUri } from "@/lib/storage/ipfs";

/**
 * Public IPFS gateway configuration (no secrets). Only these approved origins
 * are ever used to build fetch/display URLs; metadata can never inject a URL.
 */
const DEFAULT_PRIMARY = "https://gateway.pinata.cloud/ipfs";
// Path-style gateways only: subdomain gateways (e.g. dweb.link) redirect to
// another origin, which fetchIpfsJson deliberately refuses.
const DEFAULT_FALLBACKS = ["https://ipfs.io/ipfs"];

function normalizeGatewayBase(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && !(url.protocol === "http:" && url.hostname === "localhost")) return null;
    if (url.username || url.password || url.search || url.hash) return null;
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}

/** Ordered, de-duplicated approved gateway bases, e.g. `https://ipfs.io/ipfs`. */
export function getGatewayBases(): string[] {
  const primary = normalizeGatewayBase(process.env.NEXT_PUBLIC_IPFS_GATEWAY_URL ?? "") ?? DEFAULT_PRIMARY;
  const configuredFallbacks = (process.env.NEXT_PUBLIC_IPFS_FALLBACK_GATEWAYS ?? "")
    .split(",")
    .map((value) => normalizeGatewayBase(value))
    .filter((value): value is string => Boolean(value));
  const fallbacks = configuredFallbacks.length ? configuredFallbacks : DEFAULT_FALLBACKS;
  return [...new Set([primary, ...fallbacks])];
}

/** Gateway URL for an already-validated reference, using gateway `index`. */
export function buildGatewayUrl(ref: ParsedIpfsUri, index = 0, bases = getGatewayBases()): string {
  const base = bases[Math.min(index, bases.length - 1)];
  return ref.path ? `${base}/${ref.cid}/${ref.path}` : `${base}/${ref.cid}`;
}

/** All candidate gateway URLs for an `ipfs://` URI, or [] if the URI is invalid. */
export function resolveIpfsGatewayUrls(uri: unknown, bases = getGatewayBases()): string[] {
  const ref = parseIpfsUri(uri);
  if (!ref) return [];
  return bases.map((_, index) => buildGatewayUrl(ref, index, bases));
}

export type IpfsFetchErrorKind = "invalid_uri" | "timeout" | "unavailable" | "too_large" | "malformed";

export class IpfsFetchError extends Error {
  constructor(public readonly kind: IpfsFetchErrorKind, message: string) {
    super(message);
    this.name = "IpfsFetchError";
  }
}

export interface FetchJsonOptions {
  timeoutMs?: number;
  maxBytes?: number;
  /** Rounds over the full gateway list (bounded). */
  rounds?: number;
  fetchImpl?: typeof fetch;
  bases?: string[];
}

/**
 * Fetches and JSON-parses IPFS content through approved gateways with a
 * per-request timeout, size cap, no redirects to other origins, and bounded
 * fallback across gateways. Never fetches a URL taken from content.
 */
export async function fetchIpfsJson(uri: unknown, options: FetchJsonOptions = {}): Promise<unknown> {
  const { timeoutMs = 6000, maxBytes = 16 * 1024, rounds = 1, fetchImpl = fetch, bases = getGatewayBases() } = options;
  const urls = resolveIpfsGatewayUrls(uri, bases);
  if (urls.length === 0) throw new IpfsFetchError("invalid_uri", "Invalid IPFS reference.");

  let lastKind: IpfsFetchErrorKind = "unavailable";
  for (let round = 0; round < Math.max(1, rounds); round += 1) {
    for (const url of urls) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(url, {
          signal: controller.signal,
          redirect: "follow",
          headers: { Accept: "application/json" },
        });
        // Only accept responses that stayed on the approved gateway origin.
        if (response.url && new URL(response.url).origin !== new URL(url).origin) {
          lastKind = "unavailable";
          continue;
        }
        if (!response.ok) {
          lastKind = "unavailable";
          continue;
        }
        const declared = Number(response.headers.get("content-length") ?? "0");
        if (declared > maxBytes) throw new IpfsFetchError("too_large", "Content too large.");
        const text = await response.text();
        if (text.length > maxBytes) throw new IpfsFetchError("too_large", "Content too large.");
        try {
          return JSON.parse(text) as unknown;
        } catch {
          throw new IpfsFetchError("malformed", "Content is not valid JSON.");
        }
      } catch (error) {
        if (error instanceof IpfsFetchError) throw error; // content problems don't improve on another gateway
        lastKind = controller.signal.aborted ? "timeout" : "unavailable";
      } finally {
        clearTimeout(timer);
      }
    }
  }
  throw new IpfsFetchError(lastKind, lastKind === "timeout" ? "IPFS gateways timed out." : "Content unavailable on IPFS gateways.");
}
