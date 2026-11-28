# Project Context

## Product Vision

**ORBYT** is a decentralized social media web application built for a Team1 Avalanche hackathon. It combines a consumer-grade social networking experience with user-controlled wallet identities, verifiable content authorship, peer tipping, and smart-contract escrowed bounties.

The application rests on three pillars:

- **OWN:** Wallet-controlled digital identities, public content authorship, and digital assets.
- **EARN:** Direct peer tipping and financially incentivized social bounties.
- **BUILD:** An extensible ecosystem prepared for future wallet-powered mini-applications.

The product must feel like a refined consumer social network first—never a cryptocurrency exchange or a noisy blockchain dashboard.

## Hackathon Requirements

- Target network: **Avalanche Fuji C-Chain (Testnet)**
- Chain ID: `43113` (`0xa869`)
- Native Currency: `AVAX`
- RPC Endpoint: `https://api.avax-test.network/ext/bc/C/rpc`
- Explorer: `https://explorer-test.avax.network/c-chain`
- Mandatory deliverable: At least one genuinely deployed, working smart contract on Avalanche Fuji Testnet.
- Hard constraints:
  - Never simulate a failed or unexecuted blockchain transaction as successful.
  - Never deploy to Mainnet or process real-money assets during hackathon development.
  - Never represent testnet tokens as holding real monetary value.
  - Never request, transmit, or store users' private keys or seed phrases.

## Scope & Priority Roadmap

### P0 — Mandatory Core Product (Current Focus)

Implemented incrementally across dedicated feature steps:

1. **Phase 0 (Complete):** Next.js App Router foundation, dark design system, Outfit/Nunito typography, responsive three-column shell, initial routes (`/`, `/bounties`, `/wallet`, `/profile`), centralized Avalanche Fuji configuration, and project documentation.
2. **Wallet Connectivity (Phase 1, implemented):** Core Wallet & MetaMask (EIP-6963), account/network change detection, Fuji switching, live AVAX balance, rejection handling. SIWE message-signing sessions are deferred until a nonce/session store exists.
3. **User Profiles (Phase 3 done except deployment):** `SocialRegistry` usernames (unique, canonical, immutable, wallet-owned), onboarding, `/profile` and `/u/[username]`. Display names, bios, avatars and covers via IPFS come in Phase 4; follow/unfollow later. See `docs/IDENTITY.md`.
4. **Social Media Feed:** Phase 5 (implemented; PostRegistry deployed on Fuji, live check pending) adds `PostRegistry` posts: composer with text and up to 4 images, IPFS content, on-chain authorship, `/post/[id]`, profile post lists and on-chain verification. See `docs/POSTS.md`. Phase 6 added social bounties (`docs/BOUNTIES.md`). Phase 7 made Home a global chronological feed of posts and bounties (`docs/ARCHITECTURE.md` → Global Feed). Still to come: reactions, comments and follows.
5. **Decentralized Storage (Phase 4, implemented; live verification pending):** Pinata public IPFS uploads behind SIWE auth and rate limits, canonical `ipfs://` URIs, approved-gateway retrieval, profile customization via `SocialRegistry.updateProfileMetadata`. See `docs/STORAGE.md` and `docs/AUTHENTICATION.md`.
6. **Native ERC-20 Token (Phase 2: contract/tests/frontend done, Fuji deployment pending):** `ORBYTToken` (ORBYT/ORBT, 18 decimals, fixed 10,000,000 supply to a treasury, OpenZeppelin 5.6.1). Distribution = manual treasury transfers. See `docs/TOKEN.md`. **Direct Tipping** comes later, with receipt verification.
7. **Social Bounties:** Smart-contract escrowed bounties (`BountyEscrow.sol`) with creation, submissions, winner selection, payouts, and deterministic expiration refunds.
8. **Wallet & Earnings Dashboard:** Real Fuji AVAX & token balances, tip/bounty earnings, filterable activity, transfers, and explorer links.

### P1 — Future Features (Deferred)

- Engage-to-Earn funded reward pools, Proof of Contribution, reputation scores, anti-spam rules.
- Mini-app discovery hub (`BountyHub`, `VoteChain`), on-chain polling, and advanced earnings analytics.

### P2 — Future Expansion (Deferred)

- Interest-based communities, DAO governance, treasuries, private messaging, advanced notifications/search, `BrainBattle`, `FundTogether`, and third-party mini-app SDKs.

## Technology Stack

- **Frontend:** Next.js 16 (App Router, Webpack bundler configured for Node 24 Windows compatibility), React 19, TypeScript (strict), Tailwind CSS v4 (`@tailwindcss/postcss`), Radix UI / shadcn conventions, Motion for React (`motion/react`), Lucide React.
- **Blockchain (upcoming phases):** Avalanche Fuji C-Chain, Solidity, OpenZeppelin Contracts, `wagmi`, `viem`, TanStack Query, Hardhat.
- **Storage & Backend (upcoming phases):** IPFS, Pinata (server-side credentials only), Next.js Route Handlers, optional Supabase for indexing/caching only.
- **Hosting:** Vercel (web app), Avalanche Fuji Testnet (contracts).

## Development Constraints

- Implement only the requested milestone per step; keep non-activated UI controls honest.
- Never fabricate live balances, posts, user profiles, or transactions.
- Centralize branding (`src/config/app.ts`), navigation (`src/config/navigation.ts`), chain configuration (`src/config/chains.ts`), and contract addresses (`src/config/contracts.ts`).
- Do not claim IPFS content is permanently guaranteed or that public blockchain/IPFS records can be permanently erased.
