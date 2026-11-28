import "server-only";

/**
 * Server-only configuration. These values are NEVER prefixed with
 * NEXT_PUBLIC_ and never sent to the browser or included in responses/logs.
 */
export interface AuthConfig {
  sessionSecret: string;
  redisUrl: string;
  redisToken: string;
}

export function getAuthConfig(): AuthConfig | null {
  // Trimmed so stray whitespace/BOMs from copy-paste or CLI uploads don't disable auth.
  const sessionSecret = (process.env.AUTH_SESSION_SECRET ?? "").trim();
  // Upstash console names, or the names injected by Vercel's Upstash (KV) integration.
  const redisUrl = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "").trim();
  const redisToken = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "").trim();
  if (sessionSecret.length < 32 || !redisUrl.startsWith("https://") || !redisToken) return null;
  return { sessionSecret, redisUrl, redisToken };
}

export function getPinataJwt(): string | null {
  const jwt = process.env.PINATA_JWT?.trim();
  return jwt ? jwt : null;
}

/** Optional dedicated gateway domain (e.g. "example.mypinata.cloud"); not required for uploads. */
export function getPinataGateway(): string | undefined {
  return process.env.PINATA_GATEWAY?.trim() || undefined;
}

/**
 * Origin that SIWE messages must be bound to. Uses NEXT_PUBLIC_APP_URL in
 * deployments; falls back to the request's own origin (local development).
 */
export function getExpectedOrigin(request: Request): { origin: string; domain: string } {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const url = new URL(configured || request.url);
  return { origin: url.origin, domain: url.host };
}

export type StorageUnavailableReason = "auth_not_configured" | "storage_not_configured" | "registry_not_configured";

export function getStorageAvailability(registryConfigured: boolean): { enabled: boolean; reasons: StorageUnavailableReason[] } {
  const reasons: StorageUnavailableReason[] = [];
  if (!getAuthConfig()) reasons.push("auth_not_configured");
  if (!getPinataJwt()) reasons.push("storage_not_configured");
  if (!registryConfigured) reasons.push("registry_not_configured");
  return { enabled: reasons.length === 0, reasons };
}
