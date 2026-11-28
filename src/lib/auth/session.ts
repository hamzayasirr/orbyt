import { SignJWT, jwtVerify } from "jose";
import { getAddress } from "viem";
import type { KvStore } from "@/lib/server/kv";

/**
 * Wallet sessions: a short-lived HS256 JWT in an HttpOnly cookie, plus a
 * server-side record (`auth:session:<jti>`) so sessions can be revoked on
 * sign-out. A token is only valid while its record exists.
 */
export const SESSION_COOKIE = "orbyt_session";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;
const ISSUER = "orbyt";
const sessionKey = (jti: string) => `auth:session:${jti}`;

export interface WalletSession {
  address: `0x${string}`;
  chainId: number;
  jti: string;
  expiresAt: number; // unix seconds
}

function secretKey(secret: string) {
  if (secret.length < 32) throw new Error("AUTH_SESSION_SECRET must be at least 32 characters");
  return new TextEncoder().encode(secret);
}

export async function createSession(params: {
  kv: KvStore;
  secret: string;
  address: `0x${string}`;
  chainId: number;
  now?: number;
}): Promise<{ token: string; session: WalletSession }> {
  const jti = crypto.randomUUID();
  const issuedAt = Math.floor((params.now ?? Date.now()) / 1000);
  const expiresAt = issuedAt + SESSION_TTL_SECONDS;
  const address = getAddress(params.address);

  await params.kv.set(sessionKey(jti), address.toLowerCase(), SESSION_TTL_SECONDS);
  const token = await new SignJWT({ chainId: params.chainId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(address)
    .setJti(jti)
    .setIssuer(ISSUER)
    .setIssuedAt(issuedAt)
    .setExpirationTime(expiresAt)
    .sign(secretKey(params.secret));

  return { token, session: { address, chainId: params.chainId, jti, expiresAt } };
}

/** Returns the session if the token is authentic, unexpired and not revoked. */
export async function readSession(params: {
  kv: KvStore;
  secret: string;
  token: string | undefined;
  now?: number;
}): Promise<WalletSession | null> {
  if (!params.token) return null;
  try {
    const { payload } = await jwtVerify(params.token, secretKey(params.secret), {
      issuer: ISSUER,
      algorithms: ["HS256"],
      currentDate: params.now ? new Date(params.now) : undefined,
    });
    if (!payload.sub || !payload.jti || typeof payload.exp !== "number" || typeof payload.chainId !== "number") return null;
    const stored = await params.kv.get(sessionKey(payload.jti));
    if (!stored || stored !== payload.sub.toLowerCase()) return null; // revoked or tampered
    return {
      address: getAddress(payload.sub),
      chainId: payload.chainId,
      jti: payload.jti,
      expiresAt: payload.exp,
    };
  } catch {
    return null;
  }
}

export async function revokeSession(kv: KvStore, jti: string): Promise<void> {
  await kv.del(sessionKey(jti));
}
