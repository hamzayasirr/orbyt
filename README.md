# ORBYT

**Own your identity. Earn for your work.** ORBYT is a decentralized SocialFi app on **Avalanche**. Your wallet is your identity, posts live on IPFS with on-chain authorship, and **social bounties** lock ORBT rewards in a smart-contract escrow that pays the winner automatically.

Built for the **Team1 Avalanche hackathon**. Runs on **Avalanche Fuji testnet**; ORBT is a testnet token with no monetary value.

**Live app:** https://orbyt-nine-peach.vercel.app

## What you can do

- **Connect a wallet:** Core or MetaMask, with automatic Fuji network switching and live AVAX and ORBT balances.
- **Use ORBT:** a fixed-supply ERC-20 (10,000,000 ORBT). Send it and see your on-chain activity.
- **Claim an identity:** a unique on-chain username, plus a profile (avatar, cover, display name, bio, website) stored on IPFS and linked from the chain.
- **Post:** text and up to 4 images, stored on IPFS, with authorship and time registered on-chain. Every post has a public page and an on-chain verification panel.
- **Browse the global feed:** every user's posts and bounties in one chronological timeline, with All, Posts and Bounties tabs, readable without a wallet.
- **Like, comment and reply:** on posts and bounties, with one-level reply threads and likes on comments. Counts and authorship live on-chain, and comment text lives on IPFS.
- **Run social bounties:**
  1. Create a task and lock an ORBT reward in escrow.
  2. Anyone with a profile can submit a solution.
  3. The creator picks a winner, and the contract pays the full reward in the same transaction.
  4. If no winner is picked within 48 h after the deadline, the creator can refund the reward.
- **Sign in with your wallet:** a gasless SIWE (EIP-4361) signature protects uploads. No passwords, no custodial keys.

## Smart contracts (Avalanche Fuji, chain 43113)

| Contract | Purpose | Address |
| --- | --- | --- |
| `ORBYTToken` | ORBT ERC-20, fixed supply | [`0x2e352d4E8D7ac033E9cf4D799a32DE14B55a2B9a`](https://testnet.snowtrace.io/address/0x2e352d4E8D7ac033E9cf4D799a32DE14B55a2B9a) |
| `SocialRegistry` | Usernames + profile metadata URIs | [`0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7`](https://testnet.snowtrace.io/address/0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7) |
| `PostRegistry` | Post IDs, authorship, content URIs | [`0x61b3063114672cC316f72c593B47dE2C79d3D381`](https://testnet.snowtrace.io/address/0x61b3063114672cC316f72c593B47dE2C79d3D381) |
| `BountyEscrow` | ORBT reward escrow, submissions, payouts, refunds | [`0x91e040e2E990fC99C2e47De106E67292F30e4BE0`](https://testnet.snowtrace.io/address/0x91e040e2E990fC99C2e47De106E67292F30e4BE0) |
| `SocialInteractions` | Likes, comments, threaded replies | [`0x3414af425BA9E71Ffa6167B20E228F11fa60481B`](https://testnet.snowtrace.io/address/0x3414af425BA9E71Ffa6167B20E228F11fa60481B) |

**Contract properties:**
- No admin keys, no fees, no upgradeable proxies.
- `BountyEscrow` uses OpenZeppelin `SafeERC20` and `ReentrancyGuard`, updates state before every transfer, and can settle each bounty only once.
- Sources are in [`contracts/contracts`](contracts/contracts); deployment steps are in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Architecture

```
Browser (Next.js + wagmi/viem)
  ├─ reads/writes ──► Avalanche Fuji: ORBYTToken · SocialRegistry · PostRegistry · BountyEscrow · SocialInteractions
  ├─ reads content ─► public IPFS gateways (approved list, size/time limits, schema-validated)
  └─ uploads ───────► Next.js API routes ──► Pinata (IPFS pinning)
                          └─ SIWE session + on-chain profile check + rate limits (Upstash Redis)
```

- **The chain is the source of truth** for identity, ownership, timestamps, rewards, deadlines and payouts. IPFS JSON is presentation data only and is validated on read.
- **There is no database.** Redis stores only sign-in nonces, sessions and rate-limit counters.
- **Secrets stay server-side.** The Pinata key, Redis credentials and session secret never reach the browser.

Details: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`docs/BOUNTIES.md`](docs/BOUNTIES.md) · [`docs/POSTS.md`](docs/POSTS.md) · [`docs/IDENTITY.md`](docs/IDENTITY.md) · [`docs/STORAGE.md`](docs/STORAGE.md) · [`docs/AUTHENTICATION.md`](docs/AUTHENTICATION.md) · [`docs/TOKEN.md`](docs/TOKEN.md)

## Tech stack

- **App:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Radix UI, Motion
- **Web3:** wagmi, viem, TanStack Query
- **Storage and server:** Pinata (IPFS), Upstash Redis, sharp (image processing), zod
- **Contracts:** Hardhat, Solidity 0.8.24, OpenZeppelin 5
- **Tests:** Vitest + Hardhat/Chai

## Run locally

Requires Node.js 20+.

```bash
npm install
cp .env.example .env.local   # then fill in the values (see below)
npm run dev                  # http://localhost:3000
```

**Environment variables:**
- **Public, set in `.env.example`:** the five contract addresses (`NEXT_PUBLIC_*_ADDRESS`, plus deploy tx/block) and `NEXT_PUBLIC_APP_URL`.
- **Server-only, never prefixed with `NEXT_PUBLIC_`:**
  - `PINATA_JWT`: a scoped Pinata key with Files: Write
  - `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`
  - `AUTH_SESSION_SECRET`: a random string of at least 32 characters

Uploads and sign-in stay disabled until these are set; the rest of the app still works read-only.

## Tests

```bash
npm test                          # frontend: 119 tests (schemas, publishing, bounty and interaction workflows, feed paging, auth, storage)
cd contracts && npm install && npm test   # contracts: 88 tests (token, registry, posts, escrow, interactions)
npm run lint && npm run typecheck && npm run build
```

The contract tests use the real `ORBYTToken` and `SocialRegistry` implementations. They cover:
- exact escrow amounts and payouts
- double-payout and double-refund protection
- deadline edges
- independence between bounties

## Demo: a bounty end to end

1. **Wallet A** (holds ORBT and has a profile) goes to **Bounties → Create Bounty**, approves exactly the reward in ORBT, and creates the bounty. The ORBT moves into the escrow contract.
2. **Wallet B** (has a profile) opens the bounty and clicks **Submit solution**.
3. Wallet A clicks **Select winner**. The contract transfers the reward to Wallet B in the same transaction.
4. Anyone, with or without a wallet, can view the completed bounty and its payout transaction.

## Limitations

- **Testnet only:** Avalanche Fuji, and ORBT has no value.
- **Bounty decisions:** the creator alone chooses the winner. The escrow enforces custody and payout rules, not work quality, and there are no disputes, partial payouts or multiple winners.
- **Spam:** protection is limited to wallet profiles plus upload rate limits; this is not Sybil resistance.
- **Content availability:** IPFS content depends on pinning (Pinata) and public gateways. Hiding a post doesn't erase public copies.
- **Every interaction is a transaction:** each like, comment and removal needs wallet approval and a little test AVAX; there are no gasless interactions.
- **Not built yet:** follows, reposts and notifications.


## License

MIT. See [LICENSE](LICENSE). Bundled fonts (Outfit, Nunito) are under the SIL Open Font License; see the `OFL.txt` files in `src/app/fonts`.
