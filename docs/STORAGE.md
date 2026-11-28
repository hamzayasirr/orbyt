# ORBYT Decentralized Storage (IPFS + Pinata)

## Architecture

| Concern | Source of truth |
| --- | --- |
| Which metadata document is a user's current profile | `SocialRegistry.metadataURI` on Avalanche Fuji |
| Profile JSON, avatar, cover image | Public IPFS (content-addressed by CID) |
| Upload + pinning | Pinata (a **centralized service dependency** for uploading/pinning only) |
| Display | Any approved public IPFS gateway (configurable) |

Records always store canonical `ipfs://<cid>` URIs, never gateway URLs, so the gateway can change without touching on-chain data. Content is public, and anyone can re-pin it with another provider. **IPFS availability isn't guaranteed**: content stays reachable only while someone pins it. Old versions are not deleted when a profile changes.

No database or localStorage stores profile content. Upstash Redis holds only auth nonces, sessions and rate-limit counters (see `docs/AUTHENTICATION.md`).

## Modules

| File | Responsibility |
| --- | --- |
| `src/lib/storage/ipfs.ts` | CID parsing with `multiformats` (CIDv0 + CIDv1), `ipfs://cid[/path]` parsing (safe path chars, no `..`, ≤256 bytes), canonical URIs |
| `src/lib/storage/gateway.ts` | Approved gateway list, gateway URL building, `fetchIpfsJson` (timeout, size cap, bounded fallback, refuses cross-origin redirects) |
| `src/lib/storage/media.ts` | Upload categories, image rules, magic-byte detection (shared client + server) |
| `src/lib/storage/pinata.server.ts` | **Server-only** Pinata SDK client; `uploadPublicFile`, `uploadPublicJson` (public network, 30 s timeout, upstream errors never forwarded) |
| `src/lib/server/imageProcessing.ts` | sharp pipeline: decode, pixel limit, resize, WebP, EXIF stripped |
| `src/lib/identity/profileMetadata.ts` | Profile-specific schema (zod) and field rules, kept separate from generic storage |
| `src/app/api/storage/*` | `status` (GET), `images` (POST), `profile-metadata` (POST) |

Phase 5 extended this exactly that way: the `post` category (`fit: inside`, ≤ 2048 px, ≤ 3 MB WebP) and `src/lib/posts/postMetadata.ts` with `/api/storage/post-metadata`. See `docs/POSTS.md`. To extend further, add a new `UploadCategory` plus rules in `media.ts` and a new schema module. Reuse `uploadPublicFile`/`uploadPublicJson` and the same auth, rate-limit and validation flow.

## Gateways and SSRF safety

- Gateways come only from `NEXT_PUBLIC_IPFS_GATEWAY_URL` (primary, default `https://gateway.pinata.cloud/ipfs`) and `NEXT_PUBLIC_IPFS_FALLBACK_GATEWAYS` (comma-separated, default `https://ipfs.io/ipfs`). Each must be HTTPS (or `http://localhost`) without credentials or query strings.
- URLs are built as `<approved base>/<validated CID>[/<safe path>]`. Values from metadata are never fetched as URLs. `https://…` avatars in metadata are rejected by the schema.
- Metadata is fetched **in the browser** (no server-side fetch of user-controlled references). Limits: 8 s timeout per gateway, 16 KB max, JSON only. Responses redirected to another origin are refused, so path-style gateways are required.
- Images render through `<IpfsImage>`, which tries each approved gateway and then falls back to the deterministic avatar or cover.

## Media rules

| | Avatar | Cover |
| --- | --- | --- |
| Output | 512×512 WebP | 1500×500 WebP |
| Max request file | 4 MB | 4 MB |
| Max processed file | 2 MB | 3 MB |
| Max decoded pixels | 40 MP | 40 MP |
| Formats | JPEG, PNG, WebP (by magic bytes) | same |

- **Client:** checks magic bytes and the 15 MB selection limit. A canvas crop and re-encode at the exact output size produces a small upload that is already free of EXIF.
- **Server (authoritative):** size limit, magic bytes, then a full sharp decode with `limitInputPixels` (guards against decompression bombs). Then auto-orient, cover-resize and WebP encoding (quality 82, falling back to 70 and 58 to fit the size limit). sharp drops EXIF, GPS, XMP and ICC metadata by default; the tests verify GPS EXIF is gone.
- SVG, GIF, HTML and anything else are rejected. One image per request keeps requests under Vercel's 4.5 MB body limit.

## Upload protection

Every upload endpoint requires all of the following:
1. Same-origin `Origin` header (CSRF).
2. Upstash configured and `PINATA_JWT` present; otherwise 503 (fails closed).
3. A valid **SIWE session**. The wallet comes from the session cookie, never the request body.
4. That wallet **owns a SocialRegistry profile** (read from Fuji; RPC failure means deny).
5. Rate limits (durable, fixed window, shared by profile and post uploads): 60 uploads per wallet per hour, 120 per IP per hour, and 413 on oversized requests. A 4-image post uses 5 uploads.

Limitations: a person with many registered wallets gets more quota. Wallet-based limits do not stop Sybil abuse. Uploaded content can't be guaranteed deleted from IPFS.

## Profile metadata schema (v1)

```json
{
  "schemaVersion": 1,
  "displayName": "optional, ≤50 chars, no control/bidi chars",
  "bio": "optional, ≤250 chars, line breaks allowed",
  "avatar": "optional ipfs://<cid>",
  "coverImage": "optional ipfs://<cid>",
  "website": "optional http(s) URL, ≤200 chars"
}
```

- Unknown keys are dropped. `username` and `owner` in a document are ignored: identity comes from SocialRegistry only.
- Documents are uploaded as canonical JSON (stable key order) and only if the content changed.
- Reading statuses: `none` (no URI), `invalid_uri`, `unavailable` (gateway failure, retry offered), `malformed`, `unsupported` (schemaVersion ≠ 1), `ok`. All non-`ok` states keep the on-chain username, address, deterministic avatar and default cover. A metadata failure never means "not registered".
- Metadata is cached by URI forever, since IPFS content is immutable. A new on-chain URI is a new cache key.

## Publishing workflow (`useProfilePublisher`)

1. **Checks:** wallet connected, Fuji, connected wallet = profile owner, registry and storage configured.
2. **Validate text locally;** if nothing changed, publish nothing.
3. **SIWE sign-in** if there's no fresh session (one gasless signature).
4. **Upload only new or changed images.** Results are cached per selection, so retries never re-upload.
5. **Build canonical metadata.** Removed images become absent fields; unchanged ones keep their existing `ipfs://` reference.
6. **Upload metadata,** reusing the previous URI if this exact JSON was already uploaded.
7. **Verify** the document is retrievable through public gateways and matches (3 bounded rounds).
8. **Prepare the update:** `simulateContract(updateProfileMetadata(uri))`, then gas estimate.
9. **Wallet approval.** Rejection is reported as "published profile hasn't changed".
10. **Confirm:** receipt, then a `getProfile` read at that block must equal the new URI. Then React Query is invalidated, which updates the profile page, sidebar, header, wallet menu, summary and dashboard.

If the metadata upload succeeds but the transaction is rejected or fails, the uploaded files stay pinned but **are not** the user's profile. Nothing is auto-unpinned (content may be referenced elsewhere).

## Pinata setup (step by step)

1. Create an account at <https://app.pinata.cloud/> (the free plan is fine for testing).
2. Go to **API Keys → New Key**. Do **not** choose Admin. Choose scoped permissions and enable **Files: Write**, which is enough for uploads; add **Files: Read** only if uploads fail with a permission error. Name it e.g. `orbyt-uploads`.
3. Copy the **JWT** (shown once).
4. Optional: under **Gateways**, note your dedicated gateway domain (e.g. `xyz.mypinata.cloud`) for `PINATA_GATEWAY`. It isn't needed for uploads. Public display uses `NEXT_PUBLIC_IPFS_GATEWAY_URL`.
5. Put the JWT in `.env.local` (and Vercel → Settings → Environment Variables) as `PINATA_JWT`. **Never** use a `NEXT_PUBLIC_` name for it.
6. Restart the app. `GET /api/storage/status` should no longer list `storage_not_configured`.

## Tests (executed 2026-11-28, `npm.cmd test` from `D:\Social`)

48 unit tests passing, using mocks and **no live network**:
- **Storage (11):** CIDv0/v1, invalid CIDs, non-ipfs and http rejection, path traversal, gateway URLs, invalid refs never fetched, fallback to a second gateway, timeout, malformed JSON, oversized JSON, cross-origin redirect refused.
- **Media (8):** JPEG/PNG/WebP magic bytes; SVG/HTML/GIF/EXE rejected; size limits; real sharp runs (512² avatar, 1500×500 cover, GPS EXIF stripped, corrupt image, GIF, oversize file, 48 MP pixel bomb).
- **Metadata (10):** valid doc with spoofed `username`/`owner` dropped, unsupported version, malformed docs, display-name/bio limits, Unicode vs control/bidi chars, unsafe websites, bare-domain normalization, removed images absent, unchanged media preserved, canonical JSON.
- **Auth/rate limit (19):** see `docs/AUTHENTICATION.md`.

**Not yet executed (needs credentials, a deployed registry and a browser wallet):** real Pinata uploads, gateway retrieval of real CIDs, the on-chain `updateProfileMetadata` round trip, and the UI flows. See the manual checklist in `docs/PROGRESS.md`.
