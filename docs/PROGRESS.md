# Development Progress

**Current Stage:** Phase 8 — Likes, comments & replies (implemented + tested locally; SocialInteractions **deployed on Fuji 2026-11-29**, set in `.env.local`; live demo pending). Phases 0–8 are live: GitHub main and Vercel production (https://orbyt-nine-peach.vercel.app) updated 2026-11-29, with all five contracts on Fuji. The live site was checked from outside: pages 200, status shows posts/bounties/comments enabled, comment uploads guarded (403 cross-origin, 401 without a session). The live two-wallet like/comment demo is still pending.  

**Live deployment (Vercel, 2026-11-28):** https://orbyt-nine-peach.vercel.app (production). All public and server environment variables are set in Vercel, including `NEXT_PUBLIC_APP_URL`. Verified on the live site: pages 200, `/api/storage/status` → enabled/postsEnabled/bountiesEnabled all true, SIWE nonce issued. Deployed with the Vercel CLI (`npx.cmd vercel deploy --prod`); `.vercelignore` keeps `.env*`, `contracts/`, `tests/` and zips out of uploads. Not connected to GitHub yet.
**Active Target Network:** Avalanche Fuji C-Chain (`43113`)  
**Deployment Status:** ORBYTToken and SocialRegistry tested locally (41/41 total). **Neither is deployed to Fuji yet.** See `docs/DEPLOYMENT.md`.

## Phase 8 — Likes, Comments & Replies (see `docs/INTERACTIONS.md`)

**Done (local only):**
- **`SocialInteractions.sol`:**
  - likes and unlikes on posts, bounties and comments
  - comments with one-level reply threads
  - author-only hiding that preserves replies
  - per-type targets (post #1 ≠ bounty #1)
  - existence/visibility checks through the deployed PostRegistry and BountyEscrow
  - bounded pagination, no admin
- **Tooling:** the flattened file, the ABI and `check-interactions-deployment.ts`.
- **Storage:** the `/api/storage/comment-metadata` route (SIWE + profile + rate limits); status reports `commentsEnabled`.
- **UI:**
  - like and comment buttons on post and bounty cards (feed, profiles, marketplace, detail pages)
  - a discussion section on post and bounty pages (composer, threads, comment likes, owner removal with confirmation)
  - bounty comments are clearly separate from solutions
- **Tests:**
  - contracts **88/88** (9 new)
  - frontend **119/119** (11 new)
  - `typecheck`, `lint` and `build` pass

**Deployed 2026-11-29:** `0x3414af425BA9E71Ffa6167B20E228F11fa60481B` (tx `0x4e6f99346da8f7f92580eea17406a78d9e41588a6d12a4bb97f11896010854ca`, block 61780589). Validated with `check-interactions-deployment.ts`: chain 43113, linked to SocialRegistry, PostRegistry and BountyEscrow, receipt status success (deployer `0xa47a…7B6B`). `NEXT_PUBLIC_SOCIAL_INTERACTIONS_*` are set in `.env.local` (not yet in Vercel; they'll be added with the Phase 7–8 release).

**Pending:** the live two-wallet demo in `docs/INTERACTIONS.md`.

## Phase 7 — Global Social Feed

**Done (local only, not committed or deployed):**
- **Home is the global chronological feed** of all users' posts and bounties, with All, Posts and Bounties tabs. There is no "For You" or "Following". It works without a wallet.
- **Data layer:**
  - `lib/feed/pager.ts`, a pure function and tested
  - `hooks/useGlobalFeed.ts`: snapshot counts, then per-source descending ID cursors, one multicall per chunk, a k-way merge by block timestamp with a deterministic tie-break (bounty before post, then higher ID), and buffered leftovers
  - hidden posts are dropped
  - a failing or unconfigured source is reported while the other keeps showing
- **UI:**
  - reuses `PostCard` / `BountyCard`; bounty cards now carry a "Bounty" label and phase-specific actions
  - infinite scroll plus Load more/Retry, a refresh button, a "New content" pill (count check every 60 s and on focus)
  - "all caught up" end state; empty, error and partial states
- **Right sidebar:** wallet, Featured Bounties and a marketplace link. Removed: the old "For You"/"Following" placeholders, "Your latest posts" and `FeedEmptyState`.
- **Refresh:** the feed refreshes after publishing a post and after any bounty action.
- **Tests:**
  - frontend **108/108** (8 new feed tests: merge order, no duplicates or gaps across pages, tabs, hidden chunks, snapshot stability, one-source failure, bounded reads)
  - `typecheck` and `lint` pass
- **Live read check (read-only, Fuji):** the feed's count + multicall reads returned the 2 real posts and 1 bounty, merged correctly. The UI hasn't been browser-tested yet.
- **Production build:** passes (re-run during Phase 8).

## Phase 6 — Social Bounties & Escrow (see `docs/BOUNTIES.md`)

**Done and verified (automated):**
- **`BountyEscrow.sol`:**
  - ORBT escrow with `SafeERC20` + `ReentrancyGuard`
  - immutable token and SocialRegistry, validated in the constructor
  - profile-gated create and submit
  - one submission per wallet
  - creator-only atomic winner payout until submission deadline + 48 h, then creator-only refund
  - bounded newest-first pagination
  - `settledAt` recorded for locating payout transactions
  - no admin, fees or cancellation
- Tooling: `flattened/BountyEscrow.flat.sol`, the ABI (`src/lib/blockchain/abi/bountyEscrow.ts`) and `scripts/check-bounty-deployment.ts` (`npm.cmd run check-bounties`).
- **Storage:** the `bounty` image category and the `/api/storage/bounty-metadata` route (bounty + submission schemas), using the same auth, rate limits and Pinata. `status` reports `bountiesEnabled`.
- **UI:**
  - `/bounties` marketplace: Explore, My Bounties and My Submissions, with status/category filters and search over loaded results, Load more
  - `/bounties/[id]`: role-aware actions, submissions list, winner/refund panels, real tx links, on-chain details
  - Create Bounty dialog (exact-amount approval, then create)
  - Submit Solution dialog (text, images, links, preview)
  - Select winner / Refund confirmation dialogs
  - Featured Bounties panel on home; a Post/Bounty switch in the composer
- **Tests:**
  - contracts **79/79** (19 new)
  - frontend **100/100** (20 new, mocked)
  - `typecheck`, `lint` and `build` pass

**Deployed 2026-11-28:** `0x91e040e2E990fC99C2e47De106E67292F30e4BE0` (tx `0x7e81932a629ce780e5c8645fc794c3272e3ba508eeefb52c0b716d1844ce588f`, block 61775041). Validated with `check-bounty-deployment.ts`: chain 43113, linked to ORBT `0x2e35…2B9a` and SocialRegistry `0x6C5F…Bfc7`, review period 48 h, page size 50, receipt status success. `NEXT_PUBLIC_BOUNTY_ESCROW_*` are set in `.env.local`.

**Pending (needs you):** the same env vars on Vercel, then the live demo in `docs/BOUNTIES.md`.

## Phase 5 — Decentralized Post Creation & Publishing

**Done and verified (automated):**
- **`PostRegistry.sol`:**
  - author = `msg.sender`, SocialRegistry profile required
  - sequential IDs from 1; `ipfs://` URI ≤ 256 bytes
  - author-only update and hide (hide is a flag, not deletion)
  - bounded newest-first pagination (author + global, max 50)
  - events `PostCreated`, `PostUpdated` and `PostHidden`
  - the constructor validates the SocialRegistry address
  - SocialRegistry is untouched
- Tooling: `flattened/PostRegistry.flat.sol`, the generated ABI (`src/lib/blockchain/abi/postRegistry.ts`) and `scripts/check-post-deployment.ts` (`npm.cmd run check-posts`).
- **Storage:** the existing Pinata/SIWE/rate-limit pipeline is extended:
  - `post` image category: proportional resize ≤ 2048 px, WebP ≤ 3 MB, EXIF stripped
  - new `/api/storage/post-metadata` route (v1 schema)
  - upload limits raised to 60/h per wallet and 120/h per IP for multi-image posts
  - `/api/storage/status` reports `postsEnabled`
- **Publishing:**
  - one app-wide composer opened from the sidebar, home and mobile
  - text, multiple images with previews, reorder/replace/remove and alt text, drag-and-drop
  - per-wallet text drafts and a first-post public notice
  - all gating states covered
  - honest progress stages, retries without re-uploads, delayed confirmation resumed by its real hash
  - `PostCreated` decoded from the configured registry only, then read back
- **Reading:**
  - `/post/[id]` public page
  - real posts on profiles (count, Load more, hidden filtered)
  - "Your latest posts" on home
  - `PostCard` with author, safe links, Show more, 1–4 image layouts, full-screen viewer, Share/Copy link
  - on-chain verification panel (CID, registry, real tx hash or contract link)
- **Tests:**
  - contracts **60/60** (19 new)
  - frontend **80/80** (32 new, mocked wallet/RPC/IPFS)
  - `typecheck`, `lint` and `build` pass
- **Smoke test** (production server, no PostRegistry configured):
  - pages and `/post/1` return 200
  - status shows `postsEnabled:false`
  - cross-origin post-metadata is rejected with 403
  - same-origin post-metadata returns 503 `posts_unavailable` (fails closed)
  - no secret names in `.next/static`
- Docs: `docs/POSTS.md`.

**Deployed 2026-11-28:** `0x61b3063114672cC316f72c593B47dE2C79d3D381` (tx `0xdb2a246e579f8ef2c57640ab5d3a680e7cab32bf1cf2a9d880ee8d01f0a603f0`, block 61773351). Validated with `check-post-deployment.ts`: chain 43113, bytecode present, linked to SocialRegistry `0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7`, constants 1/256/50, URI validator correct, receipt status success. `NEXT_PUBLIC_POST_REGISTRY_*` are set in `.env.local`.

**Pending (needs you):** the same env vars on Vercel, then the manual checklist below (no live post published yet).

### Manual end-to-end test (Phase 5)
1. With a registered wallet, click **Create a Post** in the sidebar. Type text and attach an image (try drag-and-drop, alt text, reorder).
2. Click **Publish**. If prompted, sign in (gasless). Watch the images upload and the content publish, then approve the Fuji transaction.
3. A "Post published" toast appears. Click **View post** to open `/post/<id>`.
4. Open **On-chain**:
   - the CID opens on IPFS and the JSON matches
   - the tx link shows `createPost` from your wallet
   - the registry link opens the contract
5. Open your profile: the post is listed and the count went up. Refresh, then open the post in a private window with no wallet.
6. **Copy link** and paste it in another browser. Try **Share** on a phone.
7. Publish a text-only post, an image-only post and a 4-image post (check the 1/2/3/4 layouts and the full-screen viewer).
8. Start a post, **reject** the transaction: the draft and images stay, and **Try again** doesn't re-upload (check the network tab).
9. Type a draft, refresh: it's restored. Switch accounts: the other account sees its own (empty) draft. Switch back: the draft returns.
10. Wrong network: Switch to Fuji appears. A wallet with 0 AVAX sees the faucet notice.
11. Repeat on a phone-sized viewport (the composer is full-screen).

## Phase 4 — IPFS Integration & Profile Customization

**Done and verified (automated):**
- **SIWE authentication** (`docs/AUTHENTICATION.md`): nonce/verify/session/logout routes; single-use nonces (Upstash `SET NX` + `GETDEL`); domain, URI, chain and expiry checks; HttpOnly SameSite=Lax session JWT with a revocable Redis record; Origin-based CSRF guard; durable rate limits; account-switch sign-out (`AuthSessionSync`).
- **Storage layer** (`docs/STORAGE.md`): multiformats CID parsing, canonical `ipfs://` URIs, approved-gateway resolver with timeout, size cap, fallback and cross-origin-redirect refusal; server-only Pinata client (public network); sharp pipeline (magic bytes, pixel limit, resize, WebP, EXIF/GPS stripped); protected `images` and `profile-metadata` endpoints (session + registered profile + per-wallet/IP limits); `status` endpoint.
- **Profile metadata v1** zod schema, kept separate from generic storage; untrusted parsing (spoofed identity fields dropped, unsupported-version and malformed states).
- **UI:** owner-only Edit Profile dialog (cover/avatar upload, crop/zoom/drag, drag-and-drop, remove; display name, bio with counter, website; read-only username; discard confirmation and beforeunload guard; storage-unavailable and wrong-network states). Publishing workflow with separate storage and transaction states, upload progress, retry without re-uploading, read-back confirmation. Profile page shows display name, @handle, bio, website, custom images with independent fallbacks and a retry notice. `ProfileAvatar`, `ProfileIdentity` and `IpfsImage` are reusable. Custom identity appears in the sidebar, header chip, wallet menu, right-column summary and wallet dashboard.
- **Tests:** `npm.cmd test` → **48/48 passing** (mocked network; real sharp; real signatures from throwaway keys). Contracts: 41/41 (unchanged).
- `typecheck`, `lint`, `build` pass. Fixed during verification: the session/status API routes had been statically prerendered (now request-time via `connection()`). The production server answers correctly with no secrets (status lists missing config, cross-origin 403, uploads 503 fail-closed, all pages 200), and no secret names appear in `.next/static`.

**Live verification (2026-11-28):** with Pinata, Upstash and `AUTH_SESSION_SECRET` configured locally, the full flow worked end to end: SIWE sign-in → image and metadata upload → IPFS read-back → `updateProfileMetadata` on Fuji. It needed a couple of retries at the IPFS read-back step, because new content can take a moment to become reachable through the public gateways.
- **Network note:** a Fortinet firewall on the owner's original network intercepts every public IPFS gateway (ipfs.io, gateway.pinata.cloud, dweb.link, w3s.link, 4everland.io) but not `api.pinata.cloud`. On such networks, uploads succeed but read-back and image display fail. Use a different network.
- Fixed: the avatar was rendered under the cover on the profile page and in the editor (stacking context, now `relative z-10`).
- **Remaining:** set the same variables plus `NEXT_PUBLIC_APP_URL` on Vercel; finish the rest of the manual checklist below.

### Manual end-to-end test (Phase 4)
1. Configure `.env.local` (see `.env.example`, `docs/STORAGE.md`, `docs/AUTHENTICATION.md`) and run `npm.cmd run dev`. `/api/storage/status` should return `{"enabled":true}`.
2. Connect a wallet that has a registered username → `/profile` → **Edit profile**.
3. Upload an avatar and a cover (try dragging and zooming), enter a display name, a bio with a line break, and a website (try `javascript:x` → error).
4. **Save changes:** sign the gasless sign-in message, watch the upload stages, then approve the transaction.
5. After "Profile updated", open the tx link: `updateProfileMetadata` succeeded. Optionally run `getProfile` on the registry: `metadataURI` is the new `ipfs://` URI.
6. Open `https://ipfs.io/ipfs/<cid>` from that URI: the JSON matches.
7. Refresh, then open `/u/<username>` in a private window with no wallet: same profile.
8. Edit only the bio and save. The network tab should show **no** image uploads (reuse).
9. Edit again and **reject** in the wallet: the published profile is unchanged; **Try again** shouldn't re-upload.
10. Switch accounts in the wallet: the session is cleared, and the old account's profile can't be edited.
11. Remove the avatar and save: the deterministic avatar returns.
12. Repeat on a phone-sized viewport.

## Phase 3 — Decentralized Profiles & Identity

**Done and verified:**
- `contracts/contracts/SocialRegistry.sol`: one profile per wallet, unique canonical usernames (3–24, `a-z0-9_`) enforced on-chain, immutable usernames, owner-only `ipfs://` metadata URI updates (max 256 bytes, empty allowed), block-timestamp registration, `ProfileRegistered` / `ProfileMetadataUpdated` events with indexed account, custom errors, no admin/fees/token/proxy.
- **41/41 contract tests passing** (12 ORBYTToken unchanged + 29 SocialRegistry). See `docs/IDENTITY.md`.
- ABIs for both contracts exported from artifacts; `flattened/SocialRegistry.flat.sol`; read-only `check-registry-deployment.ts`; `npm run check-registry`.
- Frontend: `SOCIAL_REGISTRY` config + env vars; on-chain registry validation; profile lookups by address/username; debounced availability; `useMyProfile` state machine (lookup errors never mean "no profile"); onboarding dialog (welcome → username → review → transaction → welcome) with simulation, fee estimate, AVAX check, receipt + on-chain confirmation; `/profile` for every state; public `/u/[username]` (no wallet needed, not-found state); deterministic cover; @username in sidebar, header chip, wallet menu and wallet summary; Create Post offers profile creation to unregistered users and stays honestly "coming soon".
- Shell navigation wrapped in Suspense so the dynamic `/u/[username]` route builds as a partial prerender (static routes unchanged).
- `typecheck`, `lint`, `build` pass with **no** registry or token address configured; `next start` serves `/`, `/wallet`, `/profile`, `/bounties`, `/u/*` (HTTP 200).

**Deployed 2026-11-28:** `0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7` (tx `0xb576cde8320d97fa7a6f183da7745818527cd29748dfd4e69b2dbe6fecd0ce6f`, block 61769116). `check-registry-deployment.ts` validated it: chain 43113, bytecode present, constants 3/24/256, `isValidUsername` samples correct, receipt status success. `NEXT_PUBLIC_SOCIAL_REGISTRY_*` are set in `.env.local`. Source verification: not reported. A manual registration through the UI succeeded (2026-11-28) after fixing an update-depth loop in `useRegisterProfile`/`useTokenTransfer` (unstable `reset` from depending on the whole `useWriteContract` result). Still to do: the same env vars on Vercel.

**Awaiting manual verification after deployment:** availability states against the live registry, register flow, rejected registration (input kept), duplicate username race, insufficient AVAX, wrong-network block, identity everywhere after confirmation, account switch, reload persistence, public profile without wallet, copy link/address, mobile layout. Also check in a browser that `/u/*` renders the sidebar after hydration (it isn't in the server HTML for that route).

## Phase 2 — ORBYT Token (ORBT)

**Done and verified:**
- `contracts/` Hardhat package (Hardhat 2.30.0, toolbox 5.0.0, OpenZeppelin 5.6.1, solc 0.8.24, EVM `shanghai`, optimizer 200), isolated from the Next.js app.
- `ORBYTToken.sol`: fixed 10,000,000 ORBT to an explicit treasury, no admin/mint/burn/proxy, `InvalidTreasury` zero check.
- **12/12 Hardhat tests passing** (metadata, supply, treasury, zero-address, transfers, insufficient balance, approve/allowance/transferFrom, unauthorized transferFrom, events, no extra minting).
- ABI exported from the real artifact (`src/lib/blockchain/abi/orbytToken.ts`); flattened source for Remix/verification (`contracts/flattened/ORBYTToken.flat.sol`); read-only `check-deployment.ts`.
- Frontend: `ORBYT_TOKEN` config (`src/config/token.ts`) + env vars; contract validation (bytecode + metadata); live ORBT balance; Send ORBT modal (validation, simulate, fee estimate, AVAX-for-fee check, approval, submitted/confirming/confirmed/rejected/failed, tx link, balance refresh); Receive modal with token contract + `wallet_watchAsset`; dashboard with separate AVAX/ORBT balances, asset list, contract link, recent activity; home wallet card shows ORBT + AVAX; ORBT token icon.
- Fixes: connected users no longer asked to connect in the feed empty state; removed the extra 40px page height that caused a body scrollbar, and side-column scrollbars are hidden while keeping independent scrolling.
- `typecheck`, `lint`, `build` pass with no token configured (unavailable state).
- Live Fuji RPC reachable (`eth_chainId` = `0xa869`). Measured: public RPC caps `eth_getLogs` at **100 blocks**, so activity reads 100-block chunks.

**Deployed 2026-11-28:** `0x2e352d4E8D7ac033E9cf4D799a32DE14B55a2B9a` (tx `0xd2a9b675a06f0bd7dbe6d1695d4350b74962be5b0582f9d636a0f2a8dbe970fc`, block 61766472). `check-deployment.ts` validated it: chain 43113, bytecode present, ORBYT/ORBT/18, total supply 10,000,000, treasury `0x40164659084A57e01fdF7f1BEb6feAa33b99E6e9` holds 10,000,000 ORBT, receipt status success. Source verification was reported successful by the owner. `NEXT_PUBLIC_ORBYT_TOKEN_*` are set in `.env.local`. Still to do: the manual wallet checks (transfer, reject, account switch, Add to wallet) and the same env vars on Vercel.

**Awaiting manual verification after deployment:** live metadata, treasury 10M balance, zero balance on another wallet, valid transfer, insufficient balance, invalid recipient, wrong network block, rejected approval, balance refresh after receipt, explorer links, account switch, Add ORBT to wallet.

## Phase 1 — Wallet Integration & Avalanche Fuji Connectivity

**Implemented (build-verified):**
- `wagmi@3.7.11`, `viem@2.58.8`, `@tanstack/react-query@5.108.4`; single config in `src/lib/blockchain/wagmi.ts` (viem `avalancheFuji`, configurable RPC, EIP-6963 discovery, generic `injected()` fallback, `ssr: true`, cookie storage).
- `BlockchainProvider` (Wagmi + QueryClient + `WalletUiProvider`) mounted once in the root layout; connect and receive modals mounted once.
- `WalletConnectModal`: Core (recommended) + MetaMask + other EIP-6963 wallets, real Installed/Install detection, pending state, duplicate-request guard, rejection/error messages, Fuji switch step after connecting on another network.
- Network: `NetworkIndicator` reflects the real wallet network (grey = target only, green = connected to Fuji, amber = wrong network, click to switch). App-wide `WrongNetworkBanner`. `NetworkSwitchPanel` with add-network (EIP-3085 via wagmi on 4902), rejection handling, Core Testnet-Mode hint and manual network details. One shared switch mutation prevents repeated popups.
- Identity: `useWalletIdentity` (checksummed + short address, wallet name, status, chainId, supported-network flag, `canTransact`, live Fuji AVAX balance via `useBalance`, bigint formatting without floats).
- Header `WalletConnectButton` (connect / connecting / reconnecting / connected chip + dropdown: copy, balance, network, receive, explorer, wallet, profile, disconnect). Sidebar identity block (deterministic `WalletAvatar`, short address, status, same menu).
- `/wallet` dashboard: disconnected prompt; connected: address + copy, live balance + refresh, network status, Receive modal, Get Test AVAX (official faucet), explorer, zero-balance funding notice, AVAX asset row.
- Home right column `WalletSummary`; profile header shows wallet identity (no fabricated username).
- Removed Phase labels / roadmap dialogs from the UI; Create a Post opens an honest "coming soon" dialog.

**Authentication status:** wallet *connection* only. SIWE (EIP-4361) server sessions are NOT implemented: no shared store exists for single-use nonces on serverless. Requirements are documented in `src/lib/auth/index.ts`. Server-protected operations (e.g. IPFS uploads) must not ship before this.

**Verification performed:** `typecheck`, `lint`, `build` pass; `next start` serves `/`, `/wallet`, `/bounties`, `/profile` (HTTP 200, no Phase labels). A live Fuji RPC call from the dev sandbox did not complete, so RPC reachability is unverified here.

**Awaiting manual verification (needs browser extensions + approvals):** Core & MetaMask connect, both installed together, rejected connect, wrong-network detection + switch + rejected switch, live/zero balance, account switch, refresh reconnection, disconnect, receive modal, responsive checks.

### Manual wallet test checklist
1. `npm.cmd run dev`, open http://localhost:3000 with no wallet: modal shows Core/MetaMask "Install".
2. Install Core and/or MetaMask, reload: both show "Installed"; connect each; reject once to see the error.
3. In MetaMask select another network: banner + amber indicator; Switch to Fuji (also try rejecting). In Core, enable Testnet Mode.
4. Check balance on `/wallet` (fund via faucet, then Refresh). A fresh account shows `0 AVAX` + funding notice.
5. Switch account in the wallet: address/avatar/balance update everywhere. Reload: reconnects. Disconnect: all wallet UI resets.

## Phase 0.1 — Lens Restyle, Fonts & ORBYT Rename (Complete)

- Renamed the product to **ORBYT** (`src/config/app.ts`, `.env.example`, `package.json`, docs); placeholder token is now `ORBYT Token` / `ORB` (still undeployed, configurable).
- New original orbit `BrandMark`.
- Replaced Inter with Nunito; Outfit/Nunito loaded from user-provided files.
- Lens-style restyle of `AppSidebar`, `ProfileSidebarPreview`, `AppHeader`, `PageWorkspace`, `ContextSidebar` (+ new `ContextSection`/`ContextChip`), pill `Tabs`, `EmptyState`, and route context panels. Colors unchanged.
- Verified: `typecheck`, `lint`, `build` pass; `/`, `/wallet`, `/bounties`, `/profile` served by `next start` with ORBYT titles.

## Completed Features

- **Phase 0 — Project Foundation**
  - Initialized Next.js 16 (`16.4.6`) with App Router, React 19, strict TypeScript, Tailwind CSS v4 (`@tailwindcss/postcss`), and ESLint (`--webpack` configured in `dev` and `build` scripts for Node 24 Windows stability).
  - Installed `motion`, `lucide-react`, `radix-ui`, `clsx`, `tailwind-merge`, `class-variance-authority`, `@fontsource/outfit`, and `@fontsource/inter`.
  - Configured centralized dark design tokens (`src/styles/tokens.css`, `src/app/globals.css`) and self-hosted Outfit + Nunito fonts from the user-provided zips (`src/app/fonts.ts`).
  - Configured global `MotionConfig reducedMotion="user"` and reusable animation variants (`src/lib/motion.ts`).
  - Built accessible UI primitives in `src/components/ui/` (`Button`, `IconButton`, `Badge`, `Avatar`, `Separator`, `Tabs`, `Tooltip`, `Dialog`, `SurfacePanel`, `EmptyState`, `Skeleton`).
  - Built responsive three-column `AppShell` / `PageWorkspace` with collapsible left `AppSidebar`, Lens-style sticky page-heading `AppHeader`, contextual `ContextSidebar`, `NetworkIndicator`, and `MobileNavigation`.
  - Created initial route foundations (`/`, `/bounties`, `/wallet`, `/profile`) with honest empty states and informational roadmap dialogs (`PhaseActionDialog`).
  - Centralized Avalanche Fuji C-Chain configuration (`src/config/chains.ts`), contract registry boundaries (`src/config/contracts.ts`), IPFS gateway config (`src/lib/storage/ipfs.ts`), and `.env.example`.

## Pending Features (P0 Roadmap)

- [x] Phase 1: Wallet connection (`wagmi`, `viem`, Core & MetaMask, Fuji switching, live AVAX balance). Manual wallet verification pending.
- [x] SIWE (EIP-4361) server sessions (Phase 4, Upstash-backed).
- [x] Phase 2: ORBYTToken implemented, tested, integrated and **deployed on Fuji** (manual UI checks pending). (`SocialRegistry.sol` is Phase 3; `BountyEscrow.sol` later.)
- [x] Phase 3: Profiles & onboarding implemented, tested and **SocialRegistry deployed on Fuji** (manual UI checks pending). IPFS metadata editing is Phase 4.
- [x] Phase 4: IPFS storage + profile customization (verified live).
- [x] Phase 5: Post creation & publishing (PostRegistry deployed; live posting verified).
- [~] Phase 6: Social bounties + ORBT escrow implemented, tested and **BountyEscrow deployed on Fuji**; live demo pending. **Priority over the global feed.**
- [ ] Next: Global chronological feed (posts via `getRecentPosts`, bounties via `getBounties`; `BountyCard` is feed-ready), then likes, comments, follows.
- [ ] Later: Direct tipping using confirmed ERC-20 transfers on Fuji.
- [ ] Later: Earnings dashboard.

## Contract Deployment Registry

| Contract | Network | Address | Status |
| --- | --- | --- | --- |
| `ORBYTToken.sol` | Avalanche Fuji (`43113`) | `0x2e352d4E8D7ac033E9cf4D799a32DE14B55a2B9a` (tx: `0xd2a9b675a06f0bd7dbe6d1695d4350b74962be5b0582f9d636a0f2a8dbe970fc`, block: 61766472, verified: yes, reported by owner) | Tested locally (12/12) |
| `SocialRegistry.sol` | Avalanche Fuji (`43113`) | `0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7` (tx: `0xb576cde8320d97fa7a6f183da7745818527cd29748dfd4e69b2dbe6fecd0ce6f`, block: 61769116, verified: not reported) | Tested locally (29 tests) |
| `PostRegistry.sol` | Avalanche Fuji (`43113`) | `0x61b3063114672cC316f72c593B47dE2C79d3D381` (tx: `0xdb2a246e579f8ef2c57640ab5d3a680e7cab32bf1cf2a9d880ee8d01f0a603f0`, block: 61773351, constructor: SocialRegistry above, verified: not reported) | Tested locally (19 tests) |
| `SocialInteractions.sol` | Avalanche Fuji (`43113`) | `0x3414af425BA9E71Ffa6167B20E228F11fa60481B` (tx: `0x4e6f99346da8f7f92580eea17406a78d9e41588a6d12a4bb97f11896010854ca`, block: 61780589, constructor: SocialRegistry, PostRegistry, BountyEscrow above, verified: not reported) | Tested locally (9 tests) |
| `BountyEscrow.sol` | Avalanche Fuji (`43113`) | `0x91e040e2E990fC99C2e47De106E67292F30e4BE0` (tx: `0x7e81932a629ce780e5c8645fc794c3272e3ba508eeefb52c0b716d1844ce588f`, block: 61775041, constructor: ORBT + SocialRegistry above, verified: not reported) | Tested locally (19 tests) |
| `BountyEscrow.sol` | Avalanche Fuji (`43113`) | `Not deployed` | Planned |

## Known Gaps & Missing Assets

- **Lens.app Reference Screenshot:** Mentioned in the master prompt but not attached or present in the workspace; layout structure followed the documented three-column Lens specification.
- **Fonts:** Resolved. User-provided Outfit + Nunito (400–700) are self-hosted; `@fontsource` packages removed. The source zips (`Outfit_Complete.zip`, `Nunito_Complete.zip`) remain in the repo root and can be deleted or git-ignored.
- **Blockchain Credentials & Contracts:** No deployer keys or Pinata JWT configured yet. WalletConnect (mobile/QR) not used in Phase 1; its project ID is reserved.
- **No toast system:** wallet errors are shown inline (modal, banner, menus).
- **No QR code** in the Receive modal (optional; avoided an extra dependency).
- **Brief reconnect state on refresh:** pages are statically rendered; wagmi restores the connection from the cookie after hydration, showing Reconnecting... momentarily.
