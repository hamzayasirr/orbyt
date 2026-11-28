<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Repository Instructions (ORBYT)

Before modifying code or adding features, read the persistent project documentation:

1. `docs/PROJECT_CONTEXT.md` — Vision, Avalanche Fuji hackathon constraints, P0/P1/P2 scope, and security rules.
2. `docs/DESIGN_SYSTEM.md` — Dark theme color tokens, Outfit/Nunito typography, layout rules, and Motion conventions.
3. `docs/ARCHITECTURE.md` — Hybrid on-chain/IPFS/indexing boundaries, directory structure, and key decisions.
4. `docs/PROGRESS.md` — Implemented modules, pending P0 roadmap, contract deployment registry, and known gaps.

### Working Standards

- Keep branding (`src/config/app.ts`), navigation (`src/config/navigation.ts`), Avalanche Fuji chain config (`src/config/chains.ts`), and contract addresses (`src/config/contracts.ts`) centralized.
- Do not fabricate wallet connections, token balances, posts, or blockchain transactions.
- Never deploy to Mainnet or expose server-side secrets (`PINATA_JWT`) to client bundles.
- Update `docs/PROGRESS.md` and `docs/ARCHITECTURE.md` whenever features, routes, or deployed contracts change.
