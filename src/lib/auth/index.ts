/**
 * Authentication overview (Phase 4).
 *
 * - Wallet CONNECTION (wagmi) identifies the account in the UI only.
 * - Server-side AUTHENTICATION uses Sign-In with Ethereum (EIP-4361):
 *   `siwe.ts` (nonce issue/verify, single-use via atomic GETDEL) and
 *   `session.ts` (HS256 JWT in an HttpOnly cookie + revocable server record).
 * - Durable state (nonces, sessions, rate limits) lives in Upstash Redis
 *   (`lib/server/upstash.server.ts`). Without it, sign-in and uploads are off.
 * - Protected endpoints read the wallet from the session only, never from the
 *   request body, and additionally require a SocialRegistry profile.
 * See docs/AUTHENTICATION.md.
 */
export { SESSION_COOKIE, SESSION_TTL_SECONDS } from "@/lib/auth/session";
export { NONCE_TTL_SECONDS, SIWE_STATEMENT } from "@/lib/auth/siwe";
