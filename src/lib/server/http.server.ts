import "server-only";
import { cookies } from "next/headers";
import { readSession, SESSION_COOKIE, type WalletSession } from "@/lib/auth/session";
import { getAuthConfig, getExpectedOrigin } from "@/lib/server/env.server";
import type { KvStore } from "@/lib/server/kv";
import type { RateLimitResult } from "@/lib/server/rateLimit";

export function jsonError(status: number, code: string, message: string, extraHeaders?: Record<string, string>) {
  return Response.json({ error: code, message }, { status, headers: { "Cache-Control": "no-store", ...extraHeaders } });
}

export function jsonOk(body: unknown, init?: ResponseInit) {
  return Response.json(body, { ...init, headers: { "Cache-Control": "no-store", ...(init?.headers ?? {}) } });
}

export function rateLimited(result: RateLimitResult) {
  return jsonError(429, "rate_limited", "Too many requests. Please wait and try again.", {
    "Retry-After": String(result.retryAfterSeconds),
  });
}

/** Best-effort client IP (first X-Forwarded-For hop set by the platform proxy). */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

/** CSRF guard for state-changing requests: Origin must be the app's own origin. */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return Boolean(origin) && origin === getExpectedOrigin(request).origin;
}

export async function readRequestSession(kv: KvStore): Promise<WalletSession | null> {
  const config = getAuthConfig();
  if (!config) return null;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return readSession({ kv, secret: config.sessionSecret, token });
}

export function sessionCookieOptions(request: Request, maxAgeSeconds: number) {
  const secure = new URL(getExpectedOrigin(request).origin).protocol === "https:";
  return { httpOnly: true, secure, sameSite: "lax" as const, path: "/", maxAge: maxAgeSeconds };
}
