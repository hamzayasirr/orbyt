# ORBYT Authentication (Sign-In with Ethereum)

Wallet **connection** (wagmi) only identifies the account in the UI. Server-protected operations (currently: IPFS uploads) need a **SIWE session**. A browser-supplied address is never trusted.

## Flow

1. On an explicit user action (Save in the profile editor), if there's no valid session for the connected wallet:
2. `POST /api/auth/nonce`: the server creates a random nonce (`viem/siwe` `generateSiweNonce`) and stores `auth:nonce:<nonce>` in Upstash with `SET NX EX 300`, so it's single-use and lives 5 minutes.
3. The browser builds an EIP-4361 message (`createSiweMessage`): domain = site host, uri = site origin, the address, chainId 43113, version 1, the nonce, issuedAt, expiration (+10 min), and a statement saying it costs no gas.
4. The wallet signs with `personal_sign`. **No transaction, no gas.**
5. `POST /api/auth/verify` → `verifySiwe` (`src/lib/auth/siwe.ts`) checks:
   - structure, address and version
   - **domain** = expected host and **URI origin** = expected origin (`NEXT_PUBLIC_APP_URL`, or the request origin in local dev)
   - **chainId** = 43113
   - issuedAt is not in the future (±2 min skew), expiration is in the future, lifetime ≤10 min, and notBefore
   - the **signature**: viem `verifyMessage` (EOA ecrecover; ERC-1271/6492 smart accounts via RPC)
   - **nonce consumed atomically** with Redis `GETDEL`; a replay or unknown nonce is rejected
6. On success: `createSession` issues an HS256 JWT (`jose`, 12 h, `sub` = address, `jti`) in cookie `orbyt_session` (**HttpOnly**, **SameSite=Lax**, **Secure** on https, path `/`). It also stores `auth:session:<jti>` → address in Redis.
7. `readSession` accepts a token only if the signature, issuer, expiry and the Redis record all match, so revoked sessions are dead immediately.

## Session lifecycle

- `GET /api/auth/session` returns `{ configured, session: { address, expiresAt } | null }`. It is always dynamic (`connection()`), never prerendered.
- `POST /api/auth/logout` deletes the Redis record and clears the cookie.
- **Account switch / disconnect:** `AuthSessionSync` (mounted once in `BlockchainProvider`) signs out any session whose address ≠ the connected wallet. The UI also treats a session as valid only for the connected wallet, and the publisher re-reads the session from the server right before uploading.
- A valid session is reused, so no repeated signature prompts.

## Hardening

- **CSRF:** all POST endpoints require `Origin` = the app origin. The cookie is SameSite=Lax.
- **Rate limits** (durable, Upstash fixed window): nonce 20/min/IP, verify 10/min/IP, uploads 20/h/wallet and 40/h/IP.
- **Fails closed:** without `AUTH_SESSION_SECRET` (≥32 chars) and Upstash, the auth endpoints return 503 and uploads stay disabled. There is no in-memory fallback in production code; `MemoryKvStore` exists for tests only.
- **Secrets:** `AUTH_SESSION_SECRET`, `UPSTASH_REDIS_REST_*` / `KV_REST_API_*` and `PINATA_JWT` are read only in `*.server.ts` modules (`import "server-only"`). The build was scanned and no secret names appear in `.next/static`. Error responses never include upstream details.

## Setup

1. **Upstash Redis:** create a free database at <https://console.upstash.com/> (any region near your Vercel region). Copy the **REST URL** and **REST token** into `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`. Alternatively, add Upstash through the Vercel Marketplace, which injects `KV_REST_API_URL` / `KV_REST_API_TOKEN`; both name pairs are accepted.
2. **Session secret:** generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` and set `AUTH_SESSION_SECRET`.
3. **Deployed origin:** set `NEXT_PUBLIC_APP_URL=https://<your-app>.vercel.app` in Vercel so SIWE messages are bound to that exact domain. Leave it empty locally (the request origin is used).

## Tests (executed 2026-11-28, mocked store + real signatures from throwaway keys)

19 tests: a valid sign-in; rejections for an invalid signature, nonce replay, an unknown nonce, an expired challenge, an over-long lifetime, a wrong domain, a wrong URI origin, a wrong chain, and malformed input. Sessions: create/read, tampered token, wrong secret, revoked (sign-out or account switch), expired, weak secret. Upload policy: unauthenticated → 401, no profile → 403, registry error → 503, session wallet only. Rate limits: window block/reset, combined wallet and IP limits.

**Not yet executed live:** a real wallet signing through the UI against a configured Upstash.

## Limitations

- Smart-contract wallets depend on RPC availability for ERC-1271 checks.
- SIWE proves control of a key, not a real-world identity, and doesn't prevent one person using many wallets.
