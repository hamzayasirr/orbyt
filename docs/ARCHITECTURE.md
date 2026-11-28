# Architecture Overview

## Hybrid Decentralized Architecture

ORBYT separates authoritative on-chain ownership/value from decentralized content addressing and responsive UI indexing:

1. **Avalanche Fuji C-Chain (Authoritative State):**
   - Wallet-owned identity and handle registration (`SocialRegistry.sol`).
   - Author-to-content CID anchoring (`SocialRegistry.sol`).
   - Native ERC-20 testnet utility token balances & transfers (`SocialToken.sol`).
   - Bounty reward escrow, winner settlement, and expiration refunds (`BountyEscrow.sol`).
2. **IPFS / Pinata (Content-Addressed Media & Payloads):**
   - Public post bodies, images/media, profile metadata JSON, and bounty descriptions.
   - Server-side Next.js route handlers will hold Pinata credentials (`PINATA_JWT`) so secrets never reach the browser.
   - Retrieval resolves CIDs through configurable gateways (`NEXT_PUBLIC_IPFS_GATEWAY_URL`).
3. **Optional Indexing / Caching (Supplementary Read Layer):**
   - Off-chain indexing/caching (when introduced) optimizes feed queries and engagement counts without acting as the source of truth for balances, ownership, or escrow state.
   - Any off-chain social interactions in early phases will be clearly documented as off-chain rather than on-chain verifiable.

## Directory Structure

```text
src/
├── app/
│   ├── fonts/outfit, fonts/nunito/  # User-provided Outfit & Nunito WOFF2 (400–700) + OFL licenses
│   ├── fonts.ts             # next/font/local configuration
│   ├── globals.css          # Tailwind v4 @theme inline + base reset + typography helpers
│   ├── layout.tsx           # Root HTML shell, MotionProvider, TooltipProvider, AppShell
│   ├── page.tsx             # / — Home feed foundation
│   ├── bounties/page.tsx    # /bounties — Bounty discovery foundation
│   ├── wallet/page.tsx      # /wallet — Wider financial workspace foundation
│   └── profile/page.tsx     # /profile — Profile & onboarding shell
├── components/
│   ├── layout/              # AppShell, AppSidebar, AppHeader, ContextSidebar, ContextSection, ComposeDialog, MobileNavigation
│   ├── providers/           # MotionProvider, BlockchainProvider (wagmi + react-query), WalletUiProvider (modals + shared Fuji switch)
│   ├── wallet/              # WalletConnectModal, WalletConnectButton, WalletMenuContent, NetworkIndicator, NetworkSwitchPanel, WrongNetworkBanner, WalletBalance, WalletSummary, WalletDashboard, WalletIdentityCard, ReceiveModal, WalletAvatar
│   └── ui/                  # Reusable primitives (Button, Badge, Avatar, Dialog, Tabs, Tooltip, etc.)
├── config/
│   ├── app.ts               # Centralized branding, pillars, and placeholder token metadata
│   ├── chains.ts            # Avalanche Fuji C-Chain (43113) config + explorer URL builders
│   ├── token.ts             # ORBYT_TOKEN: address/deploy tx/block (env), ABI, compiler, metadata
│   ├── registry.ts          # SOCIAL_REGISTRY: address/deploy tx/block (env), ABI, compiler
│   ├── env.ts               # Shared parsers for public address/hash/block env vars
│   ├── contracts.ts         # Centralized contract registry slots (null until deployed)
│   └── navigation.ts        # P0 active destinations + disabled P1/P2 expansion slots
├── lib/
│   ├── auth/                # Auth status + SIWE requirements (server sessions not yet implemented)
│   ├── blockchain/abi/      # Generated ABIs (orbytToken.ts from contracts/ artifacts)
│   ├── blockchain/          # wagmi config (wagmi.ts), wallet metadata (wallets.ts), formatting (format.ts), error mapping (errors.ts), types
│   ├── storage/             # IPFS gateway resolution helpers
│   ├── utils/               # Tailwind class merge (cn) and address formatting helpers
│   └── motion.ts            # Reusable Motion variants and transitions
└── styles/
    └── tokens.css           # Semantic CSS custom properties for dark theme (+ future light hook)
```

## Key Architectural Decisions (Phase 0)

1. **Persistent Sidebar + Per-Route `PageWorkspace`:** Mounting `AppSidebar` and `MobileNavigation` inside `RootLayout` (`AppShell`) preserves sidebar collapse state and enables continuous Motion `layoutId` transitions across route navigations, while each route renders `PageWorkspace` with its own SSR title, `layoutMode` (`"feed"` vs `"workspace"`), and `ContextSidebar` panel.
2. **Self-Hosted User Fonts via `next/font/local`:** Outfit (display) and Nunito (body) WOFF2 weights 400–700 are extracted from the user-provided `Outfit_Complete.zip` / `Nunito_Complete.zip` into `src/app/fonts/outfit/` and `src/app/fonts/nunito/` (with OFL licenses) and registered in `src/app/fonts.ts`. The earlier `@fontsource` fallback and Inter were removed. No external font requests.
3. **Zero-Simulation Boundaries:** `src/config/contracts.ts` exposes typed registry slots (null until deployed); all wallet/balance data comes from wagmi/viem.
4. **Future Route Extensibility:** `src/config/navigation.ts` defines typed `PLANNED_NAV_ITEMS` (`mini-apps`, `communities`, `notifications`, `messages`) with `enabled: false` so future phases integrate cleanly without exposing non-functional links in P0.
5. **Webpack Bundler Flag on Windows + Node 24:** Next.js `16.4.6` Turbopack hits a child-process IPC crash (`node process exited before we could connect to it`) when evaluating CSS loaders on Windows with Node `24.16.0`. Configuring `postcss.config.mjs` with `@tailwindcss/postcss` and running `next dev --webpack` / `next build --webpack` resolves this cleanly.

## Wallet Architecture (Phase 1)

- **Config:** `src/lib/blockchain/wagmi.ts` creates one wagmi config: chains `[avalancheFuji]` (viem), `http()` transport on `ACTIVE_CHAIN.rpcUrls.default` (override with `NEXT_PUBLIC_AVALANCHE_FUJI_RPC_URL`), `multiInjectedProviderDiscovery: true` (EIP-6963), a generic `injected()` fallback shown only when no EIP-6963 wallet is announced, `ssr: true`, cookie storage key `orbyt.wagmi`.
- **Wallet identification:** `src/lib/blockchain/wallets.ts` matches connectors by EIP-6963 `rdns` (Core `app.core.extension`, MetaMask `io.metamask*`) with a name fallback; `window.ethereum` is never assumed to be MetaMask.
- **Providers:** `BlockchainProvider` (client) wraps the app inside the server `RootLayout`; QueryClient created once via lazy `useState` (staleTime 30s, no polling). `WalletUiProvider` owns modal visibility and the single `useSwitchChain` mutation.
- **Persistence:** the cookie stores the connector preference only (not an auth session). Pages stay statically rendered; reconnect happens on mount (`reconnectOnMount`), shown as Reconnecting. Balance queries are keyed by address, so account switches never show the previous account's data.
- **Network policy:** only Fuji (43113) is configured. `useWalletIdentity().canTransact` is false off-Fuji; all future write actions must gate on it. Switching is always user-initiated.
- **Auth:** connection is not authentication. See `src/lib/auth/index.ts` for SIWE requirements before any protected server operation.

## Token Architecture (Phase 2)

- **Contracts package:** `contracts/` (own `package.json`, Hardhat 2.30, OZ 5.6.1, solc 0.8.24/shanghai). Excluded from the root `tsconfig` and ESLint. Outputs: artifacts → `npm run export-abi` → `src/lib/blockchain/abi/orbytToken.ts`; `flattened/ORBYTToken.flat.sol` for Remix + explorer verification.
- **Deployment:** browser-wallet only (Remix Injected Provider). The Hardhat `fuji` network has `accounts: []` and is used only for read-only validation and verification. No private keys anywhere in the repo.
- **Config:** `src/config/token.ts` is the only place holding the token address (from `NEXT_PUBLIC_ORBYT_TOKEN_ADDRESS`), deploy tx/block, ABI and metadata. `src/config/contracts.ts` references it for the registry.
- **Validation gate:** `useOrbytTokenContract` → `unconfigured | loading | no_contract | mismatch | rpc_error | ready`. Balance/transfer/activity hooks only run when `ready`, so placeholder or wrong addresses are never read as tokens.
- **Logic vs UI:** parsing/validation in `lib/blockchain/token.ts` (bigint only); chain calls in hooks (`useOrbytToken`, `useTokenTransfer`, `useTokenActivity`); components only render state. `useTokenTransfer` invalidates React Query caches after a successful receipt.
- **Activity:** direct `eth_getLogs` on the token's `Transfer` event filtered by `from`/`to`, newest-first, 100-block chunks (public Fuji RPC limit), 12 chunks per page, 4 chunks in parallel, optional floor at the deploy block. Labelled "recent".

## Identity Architecture (Phase 3)

- **Contract:** `SocialRegistry.sol` (no constructor args, independent of ORBT). Authoritative for owner, username, metadata URI and registration time. Details in `docs/IDENTITY.md`.
- **Routes:** `/profile` (own profile in every state) and `/u/[username]` (public, read-only, no wallet). The public route is a partial prerender: the shell is static, and the page reads the param client-side inside `<Suspense>`. `AppSidebar`/`MobileNavigation` use `usePathname()`, so `AppShell` wraps them in `<Suspense>` (static routes still prerender them).
- **State:** no new store. All profile data is wagmi `useReadContract` / React Query, keyed by address or username. `useMyProfile()` derives the connected wallet's state; `useDisplayIdentity()` provides `@username` or the short address to the sidebar, header, wallet menu and summary.
- **Writes:** `useRegisterProfile` (pre-checks, simulate, estimate, explicit approval, receipt, on-chain confirmation read, full query invalidation). The onboarding modal is mounted once in `BlockchainProvider` and opened via `useWalletUi().setOnboardingOpen`.
- **Metadata (Phase 4 prep):** `ProfileMetadata` type in `src/types/profile.ts`; the contract already supports `updateProfileMetadata`. Metadata will be untrusted and never override on-chain identity.

## Storage & Authentication Architecture (Phase 4)

- **Server-only modules** (`import "server-only"`): `lib/server/env.server.ts` (secrets/config), `upstash.server.ts` (KvStore), `chain.server.ts` (Fuji read client: `hasProfile`, signature verification), `http.server.ts` (origin guard, session cookie, JSON errors), `lib/storage/pinata.server.ts`.
- **Pure, unit-tested modules:** `lib/auth/siwe.ts`, `lib/auth/session.ts`, `lib/server/{kv,rateLimit,uploadAuthorization,imageProcessing}.ts`, `lib/storage/{ipfs,gateway,media}.ts`, `lib/identity/profileMetadata.ts`.
- **Route handlers** (`src/app/api/**`, all dynamic): `auth/{nonce,verify,session,logout}`, `storage/{status,images,profile-metadata}`.
- **Client:** `useAuthSession` + `AuthSessionSync`, `useStorageStatus`, `useProfileMetadata`/`useResolvedProfile` (cached by URI), `useProfilePublisher` (workflow), `useDisplayIdentity` (display name → @username → address). Components: `EditProfileDialog`, `ImageCropper`, `IpfsImage`, `ProfileAvatar`, `ProfileIdentity`.
- **Trust boundaries:** the chain decides identity and the current metadata URI; IPFS metadata is untrusted presentation data; the server trusts only the session wallet plus an on-chain `hasProfile` read; secrets never reach the client.
- **Tests:** Vitest (`vitest.config.mts`, `tests/*.test.ts`; `server-only` is stubbed for tests). On Windows run from `D:\Social` (uppercase drive) to avoid duplicate module instances.

## Posts Architecture (Phase 5)

- **Contract:** `contracts/contracts/PostRegistry.sol` holds IDs, authorship, timestamps, the content URI and the hidden flag. It is linked to SocialRegistry by a constructor argument and checks profile ownership through a minimal `ISocialRegistry.hasProfile` interface. Config is in `src/config/posts.ts` (`POST_REGISTRY`, `POST_LIMITS`, post URLs) and the ABI in `src/lib/blockchain/abi/postRegistry.ts` (generated).
- **Pure modules (unit-tested):**
  - `lib/posts/postMetadata.ts`: schema, canonical JSON, validation
  - `lib/posts/linkify.ts`: safe links
  - `lib/posts/chain.ts`: `PostCreated` decoding, bounded tx search
  - `lib/posts/drafts.ts`: per-wallet local drafts
  - `lib/posts/publishWorkflow.ts`: the publish state machine with injected wallet/RPC/IPFS
  - `lib/utils/limit.ts`: concurrency limiter
  - `lib/posts/prepareImage.ts`: browser-only image preparation
- **Server:** reuses `/api/storage/images` (new `post` category) and adds `/api/storage/post-metadata`. Both use the same SIWE + `hasProfile` + rate-limit + Pinata path. There is no new storage infrastructure.
- **Hooks:** `usePosts.ts` (`usePostRegistry`, `usePostRecord`, `usePostMetadata`, `useAuthorPosts`, `usePostCreationTx`), `usePublishPost.ts` and `useNow.ts` (external-store clock for relative times).
- **UI:** `components/social/*`. One `PostComposerDialog` and one `PostPublishedToast` are mounted in `BlockchainProvider`; every entry point calls `setComposerOpen(true)`. The route `src/app/post/[id]/page.tsx` renders `PostPage`.
- **Trust boundaries:** the chain decides the author, ID, time and current URI. Post JSON and images are untrusted and validated on read. The server never trusts a browser-supplied author.
- **Phase 6 readiness:**
  - `getRecentPosts(offset, limit)`, newest first and bounded
  - `PostCard` / `PostSkeleton` / `AuthorPostList`-style rendering
  - metadata fetched with a concurrency limit and cached by CID

## Bounties Architecture (Phase 6)

- **Contract:** `contracts/contracts/BountyEscrow.sol` holds ORBT rewards in escrow (immutable ORBT + SocialRegistry). Config is in `src/config/bounties.ts` (`BOUNTY_ESCROW`, categories, limits, URLs) and the ABI in `src/lib/blockchain/abi/bountyEscrow.ts`.
- **Pure modules (tested):**
  - `lib/bounties/metadata.ts`: bounty + submission schemas
  - `lib/bounties/workflows.ts`: create (with exact-amount approval), submit and settle flows, with injected wallet/RPC/IPFS, cached uploads/approval/pending hash
  - `lib/bounties/chain.ts`: record mapping, phase derivation, bounded tx lookup
  - `lib/blockchain/findEventTx.ts`: the generic bounded event-tx search, shared with posts
- **Client:**
  - `lib/storage/clientUpload.ts`: shared browser upload calls
  - `hooks/useBounties.ts` (reads) and `hooks/useBountyActions.ts` (writes)
  - `hooks/useLocalAttachments.ts`
  - `components/bounties/*`
- **Server:** `/api/storage/images` (`bounty` category) and `/api/storage/bounty-metadata`, using the same SIWE + profile + rate-limit + Pinata path.
- **Global dialogs:** `CreateBountyDialog` is mounted once in `BlockchainProvider` (`WalletUiProvider.isBountyComposerOpen`). Routes: `/bounties` and `/bounties/[id]`.
- **Trust:** money, deadlines, ownership and payout state come only from the contract. Metadata is untrusted presentation data.

## Global Feed (Phase 7)

**There's no new contract and no indexer:** the feed is a read-only aggregation over PostRegistry and BountyEscrow.

- **Session snapshot:** the first page reads `getPostCount()` / `getBountyCount()`. Those IDs are the session's upper bounds, so content published later never shifts pages. Refresh (manual, after publishing, or the "New content" pill) starts a new session.
- **Cursors:** each source keeps a descending ID cursor. IDs are sequential and creation-ordered, so ID order = time order. Records are read by ID in chunks of 12 with **one `multicall`** (Multicall3 on Fuji) of `getPost` / `getBounty`. No event scans.
- **Merge:** a k-way merge on `(createdAt desc, bounty before post, id desc)`. Unconsumed records stay buffered in the page param for the next page, so there are no skips or duplicates.
- **Filtering:** hidden posts are dropped (a chunk of only hidden posts doesn't end the feed). A source whose snapshot or chunk fails is reported ("Posts couldn't be loaded…") and skipped; the other source continues.
- **Tabs:** All, Posts and Bounties are separate infinite queries (`["global-feed", chain, postRegistry, escrow, tab]`), so their caches never mix.
- **Caching:**
  - feed pages: stale after 60 s, no focus refetch (to keep the scroll position)
  - counts: polled every 60 s and on focus, for the "New content" pill
  - IPFS metadata: cached by CID forever, with ≤ 4 concurrent fetches (per item via `PostCard` / `BountyCard`)
  - author profiles: deduplicated by address through the wagmi query cache
- **Known limits:** pages cost one multicall per source chunk. Profiles and metadata load per card, so very long sessions are bounded only by page size. There's no server-side cache; a future indexer could replace the pager without UI changes.

## Social Interactions (Phase 8)

- **Contract:** `SocialInteractions.sol` holds likes, comments and one-level replies, keyed by `(ContentType, id)`. It's linked to SocialRegistry, PostRegistry and BountyEscrow (constructor, immutable). Config is in `src/config/interactions.ts` and the ABI in `src/lib/blockchain/abi/socialInteractions.ts`.
- **Modules:**
  - `lib/interactions/metadata.ts`: comment schema
  - `lib/interactions/workflows.ts`: like, comment and hide flows (tested, mocked env)
  - `hooks/useInteractions.ts`: validation, `useEngagement` (one `getEngagement` call per target, batched), `useComments` / `useReplies` (bounded pages), action hooks with targeted invalidation
  - `components/interactions/*`
- **Server:** `/api/storage/comment-metadata`, using the same SIWE + profile + rate-limit + Pinata path.
- **Feed:** cards render their own `LikeButton` / `CommentButton`; feed pagination is unchanged, and full threads load only on detail pages.
