# ORBYT Token (ORBT)

> Testnet asset on Avalanche Fuji. **No real monetary value.**

## Specification

| Property | Value |
| --- | --- |
| Contract | `ORBYTToken` (`contracts/contracts/ORBYTToken.sol`) |
| Name / Symbol | `ORBYT` / `ORBT` |
| Standard | ERC-20 (OpenZeppelin Contracts `5.6.1` `ERC20`) |
| Decimals | 18 |
| Total supply | 10,000,000 ORBT (`10_000_000 * 10**18` base units), **fixed** |
| Supply recipient | `treasury_` constructor argument (immutable `treasury()`) |
| Network | Avalanche Fuji C-Chain (chain ID 43113) |

### What the contract does NOT have

No owner/admin, no external `mint`/`burn`, no pause, no fees/taxes, no
rebasing/reflections, no staking, no upgradeable proxy. `_mint` is only called
in the constructor, so the supply can never grow. A zero treasury reverts with
`InvalidTreasury()`.

## Toolchain (pinned)

| Tool | Version |
| --- | --- |
| Solidity | `0.8.24` (exact pragma) |
| EVM target | `shanghai` (supported on Avalanche C-Chain since Durango; not left to the compiler default) |
| Optimizer | enabled, 200 runs |
| OpenZeppelin Contracts | `5.6.1` |
| Hardhat / toolbox | `2.30.0` / `5.0.0` (TypeScript pinned to `5.9.3` for ts-node) |

The toolchain lives in its own package, `contracts/`, so it never touches the Next.js app's dependencies, `tsconfig` or ESLint (`contracts` is excluded from both).

## Commands

Run from `D:\Social\contracts` (see the Windows note below):

```powershell
npm.cmd install
npm.cmd run compile
npm.cmd test            # 12 tests
npm.cmd run export-abi  # writes src/lib/blockchain/abi/orbytToken.ts from the real artifact
npm.cmd run flatten     # regenerates flattened/ORBYTToken.flat.sol for Remix/verification
```

> **Windows note:** run Hardhat from an **uppercase** drive path (`D:\Social\contracts`, e.g. in PowerShell). From a lowercase `d:\` path Node loads `chai` twice and the Hardhat chai matchers fail with "Invalid Chai property: emit".

## Test results (executed 2026-11-28)

```
ORBYTToken
  deployment
    √ has the correct name, symbol and decimals
    √ mints exactly 10,000,000 ORBT to the treasury
    √ emits a mint Transfer event from the zero address
    √ rejects the zero address as treasury
  transfers
    √ transfers tokens and updates both balances
    √ rejects transfers exceeding the balance
    √ rejects transfers to the zero address
  allowances
    √ approves and tracks allowance with an Approval event
    √ transferFrom moves tokens and decreases the allowance
    √ rejects transferFrom without sufficient allowance
  fixed supply
    √ exposes no mint, burn, owner or admin functions
    √ keeps total supply constant after many transfers

12 passing
```

## Distribution model (hackathon)

- The full supply is minted to the treasury wallet at deployment.
- The treasury owner distributes ORBT to demo wallets with **ordinary ERC-20 transfers**, either:
  1. in ORBYT: connect the treasury wallet → `/wallet` → **Send ORBT** → recipient + amount → Review → Confirm in the wallet; or
  2. in the wallet app (after importing ORBT using the contract address, symbol `ORBT`, decimals `18`).
- Every recipient needs a little test AVAX for fees when they later send ORBT: <https://build.avax.network/console/primary-network/faucet>.
- There is **no** public faucet, no auto-mint on wallet connect, and no server endpoint that can move treasury funds. Treasury keys never leave the owner's wallet.

## Frontend integration

| Item | Location |
| --- | --- |
| Token config (address, ABI, deploy tx/block, compiler, metadata) | `src/config/token.ts` (`ORBYT_TOKEN`) |
| ABI (generated) | `src/lib/blockchain/abi/orbytToken.ts` |
| Amount/recipient validation (bigint, no floats) | `src/lib/blockchain/token.ts` |
| Contract validation, metadata, balance | `src/hooks/useOrbytToken.ts` |
| Transfer state machine | `src/hooks/useTokenTransfer.ts` |
| Recent Transfer events | `src/hooks/useTokenActivity.ts` |
| UI | `SendTokenModal`, `ReceiveModal`, `OrbtBalance`, `TokenActivity`, `AssetIcon`, `WalletDashboard`, `WalletSummary` |

### Environment variables (public on-chain data, not secrets)

```
NEXT_PUBLIC_ORBYT_TOKEN_ADDRESS=0x...      # required to enable ORBT features
NEXT_PUBLIC_ORBYT_TOKEN_DEPLOY_TX=0x...    # optional, shown in docs/links
NEXT_PUBLIC_ORBYT_TOKEN_DEPLOY_BLOCK=12345 # optional, lower bound for activity scans
NEXT_PUBLIC_FUJI_LOGS_BLOCK_RANGE=100      # optional; public Fuji RPC max is 100
```

Set them in `.env.local` (local) and in Vercel → Project → Settings → Environment Variables, then rebuild (`NEXT_PUBLIC_*` values are inlined at build time).

### Runtime safety

- No address configured → ORBT shows "Not available yet"; no reads, Send disabled.
- Address configured → the app checks bytecode exists on Fuji **and** that `name/symbol/decimals` equal `ORBYT/ORBT/18`; otherwise it shows a specific error and disables token actions.
- Transfers: checksum-aware recipient validation (rejects zero address and the token contract itself), exact `parseUnits` amounts, balance check, `simulateContract` + gas/fee estimate, AVAX-for-fee check, Fuji-only, explicit wallet approval, duplicate-submit guard; success is shown only after a successful receipt, then balances refetch.

## Known limitations

- **Activity is "recent" only.** The public Fuji RPC rejects `eth_getLogs` ranges over 100 blocks (verified against the live RPC). Each page scans 12 × 100 blocks (24 calls); older blocks load on demand. Use a custom RPC with `NEXT_PUBLIC_FUJI_LOGS_BLOCK_RANGE` for larger ranges.
- Transfers are shown as plain "Sent/Received", never as tips or rewards.
- No QR code in the Receive modal (avoided an extra dependency).
- Fee shown is an upper bound (`gas × maxFeePerGas`).
