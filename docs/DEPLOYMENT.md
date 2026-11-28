# Deploying ORBYT contracts to Avalanche Fuji

Two independent contracts, each with its own status:

| Contract | Status | Section |
| --- | --- | --- |
| ORBYTToken | **Deployed** 2026-11-28 | below (steps 0–8) |
| SocialRegistry | **Deployed** 2026-11-28 |
| PostRegistry | **Deployed** 2026-11-28 |
| BountyEscrow | **Deployed** 2026-11-28 |
| SocialInteractions | **Deployed** 2026-11-29 | "SocialRegistry" at the end |

ORBYTToken and SocialRegistry are independent. PostRegistry must be deployed **after** SocialRegistry, with SocialRegistry's address as its constructor argument.

## ORBYTToken

**Status: DEPLOYED** on 2026-11-28 at `0x2e352d4E8D7ac033E9cf4D799a32DE14B55a2B9a` and validated with `check-deployment.ts`. The steps below are kept for reference and redeployment.

Never paste a seed phrase or private key into Remix, this repo, `.env` files or chat. Remix uses your browser wallet ("Injected Provider") to sign.

## 0. Before you start

- A browser wallet (Core or MetaMask) on **Avalanche Fuji C-Chain (43113)**. In Core, turn on **Testnet Mode**.
- Some test AVAX for gas: <https://build.avax.network/console/primary-network/faucet>.
- Decide the **treasury address** (it receives all 10,000,000 ORBT). For the hackathon this can be the same testnet wallet you deploy from. Double-check it: it is permanent.

## 1. Load the exact tested source in Remix

1. Open <https://remix.ethereum.org/>.
2. In **File Explorer**, create a new file `ORBYTToken.flat.sol`.
3. Paste the full contents of `contracts/flattened/ORBYTToken.flat.sol` from this repo.
   - It is the locally tested `ORBYTToken.sol` with OpenZeppelin **5.6.1** sources inlined, so Remix does not download a different OpenZeppelin version.
   - If you changed the contract, regenerate it first: `cd D:\Social\contracts; npm.cmd run flatten`.

## 2. Compile with matching settings

**Solidity Compiler** tab:

| Setting | Value |
| --- | --- |
| Compiler | `0.8.24+commit.e11b9ed9` |
| Advanced configurations → Language | Solidity |
| Advanced configurations → EVM version | **shanghai** |
| Optimization | **Enabled**, runs **200** |

Click **Compile ORBYTToken.flat.sol**. There should be no errors. Warnings about multiple SPDX/pragma lines from flattening are expected and harmless.

## 3. Deploy

**Deploy & Run Transactions** tab:

1. **Environment** → `Injected Provider - Core` (or `Injected Provider - MetaMask`). Approve the connection in your wallet.
2. Check that Remix shows **Custom (43113) network** under Environment. If it shows any other chain ID, switch your wallet to Avalanche Fuji first. **Do not deploy if it is not 43113.**
3. **Account**: your testnet wallet.
4. **Contract** dropdown → select **`ORBYTToken - ORBYTToken.flat.sol`** (not `ERC20`).
5. Next to **Deploy**, fill in `treasury_` with your treasury address, e.g. `0xYourTreasuryAddress` (no quotes).
6. Click **Deploy** (transact).
7. In the wallet popup, check: network = Avalanche Fuji, fee is paid in AVAX, and it's a contract deployment. Then **Approve/Confirm**.
8. Wait for the Remix console to show a green check (status `0x1 Transaction mined and execution succeeded`).

## 4. Record the results

In the Remix console, expand the deployment entry:

- **transaction hash**: the deployment tx hash (`0x` + 64 hex)
- **contract address**: the deployed ORBYTToken address (`0x` + 40 hex). It also appears under **Deployed Contracts**.

Open `https://explorer-test.avax.network/c-chain/tx/<TX_HASH>` to confirm it on the explorer.

## 5. Validate on-chain (read-only, no keys)

From PowerShell:

```powershell
Set-Location D:\Social\contracts
$env:TOKEN_ADDRESS = "0x...deployed address..."
$env:DEPLOY_TX     = "0x...deployment tx hash..."
npx.cmd hardhat run scripts/check-deployment.ts --network fuji
```

The script checks: chain ID 43113, bytecode present, `name=ORBYT`, `symbol=ORBT`, `decimals=18`, `totalSupply=10,000,000`, the treasury balance, and the receipt (status, **block number**, contract address match). Copy the block number it prints.

## 6. Connect the frontend

Create `D:\Social\.env.local` (git-ignored):

```
NEXT_PUBLIC_ORBYT_TOKEN_ADDRESS=0x...deployed address...
NEXT_PUBLIC_ORBYT_TOKEN_DEPLOY_TX=0x...deployment tx hash...
NEXT_PUBLIC_ORBYT_TOKEN_DEPLOY_BLOCK=...block number from step 5...
```

Restart `npm.cmd run dev` (or rebuild). Add the same variables in Vercel → Settings → Environment Variables and redeploy. Then on `/wallet` with the treasury wallet connected you should see 10,000,000 ORBT.

## 7. Source verification (attempt; separate from deployment)

Deployment is valid even if verification fails. Record the verification outcome separately in `docs/PROGRESS.md`.

**Option A: Remix "Contract Verification" plugin** (Plugin Manager → activate "Contract Verification"). Select the deployed address and chain 43113, then submit to Sourcify and/or Routescan. Remix reuses the exact compiled input.

**Option B: Snowtrace / Routescan web form.** Open `https://testnet.snowtrace.io/address/<ADDRESS>` → Contract → Verify & Publish:

- Compiler type: Solidity (single file), version `v0.8.24+commit.e11b9ed9`, license MIT
- Optimization: Yes, 200 runs; EVM version: shanghai
- Source: the full `ORBYTToken.flat.sol`; contract name `ORBYTToken`
- Constructor arguments (ABI-encoded): the treasury address left-padded to 32 bytes, **without** `0x`, i.e. 24 zeros followed by the 40 hex characters of the address.

Use the **flattened** source for verification, because that is exactly what was compiled and deployed. `npx hardhat verify` compiles the non-flattened file, and its metadata hash may not match.

## 8. Update the docs

Fill in the registry table in `docs/PROGRESS.md` (address, tx hash, block, verification status).

## Deployment registry

| Field | Value |
| --- | --- |
| Network | Avalanche Fuji C-Chain (43113) |
| Contract | ORBYTToken |
| Address | `0x2e352d4E8D7ac033E9cf4D799a32DE14B55a2B9a` |
| Deployment tx | `0xd2a9b675a06f0bd7dbe6d1695d4350b74962be5b0582f9d636a0f2a8dbe970fc` |
| Block | 61766472 |
| Treasury | `0x40164659084A57e01fdF7f1BEb6feAa33b99E6e9` (deployer) |
| Source verified | Yes (reported by owner) |

---

## SocialRegistry

**Status: DEPLOYED** on 2026-11-28 at `0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7` and validated with `check-registry-deployment.ts`. It has **no constructor arguments** and does **not** need the ORBT address.

1. **Remix → File Explorer**: create `SocialRegistry.flat.sol` and paste the full contents of `contracts/flattened/SocialRegistry.flat.sol`. To regenerate it: `cd D:\Social\contracts; npm.cmd run flatten`.
2. **Solidity Compiler**: `0.8.24+commit.e11b9ed9`, Advanced → EVM version **shanghai**, Optimization **enabled, 200 runs**. Compile.
3. **Deploy & Run**: Environment `Injected Provider - Core` (or MetaMask). Confirm Remix shows **Custom (43113) network**; do not continue otherwise.
4. **Contract** dropdown: **`SocialRegistry - SocialRegistry.flat.sol`**. There are no constructor fields. Click **Deploy**.
5. In the wallet popup, check the network is Avalanche Fuji and the fee is in AVAX, then **Confirm**. Wait for the green check in the Remix console.
6. From the console entry, copy the **transaction hash** and **contract address**.
7. Validate (read-only, no keys):
   ```powershell
   Set-Location D:\Social\contracts
   $env:REGISTRY_ADDRESS = "0x...registry address..."
   $env:DEPLOY_TX        = "0x...deployment tx hash..."
   npx.cmd hardhat run scripts/check-registry-deployment.ts --network fuji
   ```
   This checks chain 43113, that bytecode exists, the rule constants (3/24/256), `isValidUsername` samples, and the receipt. It prints the **block number**.
8. Add to `D:\Social\.env.local` and to Vercel, then restart/redeploy:
   ```
   NEXT_PUBLIC_SOCIAL_REGISTRY_ADDRESS=0x...
   NEXT_PUBLIC_SOCIAL_REGISTRY_DEPLOY_TX=0x...
   NEXT_PUBLIC_SOCIAL_REGISTRY_DEPLOY_BLOCK=...
   ```
9. **Verification (attempt, separate from deployment):** Remix "Contract Verification" plugin, or Snowtrace → Verify & Publish with the flattened single file, `v0.8.24+commit.e11b9ed9`, optimization 200, EVM shanghai, MIT, contract name `SocialRegistry`, and **no** constructor arguments.
10. In ORBYT: connect a wallet, then Profile → Create profile → register a username. It should then appear at `/u/<username>`.

### SocialRegistry registry

| Field | Value |
| --- | --- |
| Network | Avalanche Fuji C-Chain (43113) |
| Address | `0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7` |
| Deployment tx | `0xb576cde8320d97fa7a6f183da7745818527cd29748dfd4e69b2dbe6fecd0ce6f` |
| Block | 61769116 |
| Source verified | Not reported |

---

## PostRegistry

**Status: DEPLOYED** on 2026-11-28 at `0x61b3063114672cC316f72c593B47dE2C79d3D381` (block 61773351). Validated with `check-post-deployment.ts`: chain 43113, bytecode present, linked to SocialRegistry `0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7`, constants 1/256/50, URI validator correct, receipt status success. Details are in `docs/POSTS.md`.

**Constructor argument `socialRegistry_`:** the deployed SocialRegistry, **`0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7`**. The constructor rejects the zero address, a wallet address, or any contract that isn't a SocialRegistry, so a wrong value makes the deployment fail instead of producing a broken contract. Never use a placeholder.

1. **Remix → File Explorer:** create `PostRegistry.flat.sol` and paste the full contents of `contracts/flattened/PostRegistry.flat.sol`. To regenerate it: `cd D:\Social\contracts; npm.cmd run flatten`.
2. **Solidity Compiler:** `0.8.24+commit.e11b9ed9`, Advanced → EVM version **shanghai**, Optimization **enabled, 200 runs**. Compile.
3. **Deploy & Run:** Environment `Injected Provider - Core` (or MetaMask). Confirm Remix shows **Custom (43113) network**; do not continue otherwise.
4. **Contract** dropdown: **`PostRegistry - PostRegistry.flat.sol`** (not `ISocialRegistry`).
5. Next to **Deploy**, enter `socialRegistry_` = `0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7` (no quotes). Click **Deploy**.
6. In the wallet popup, check that the network is Avalanche Fuji and the fee is in AVAX, then **Confirm**. Wait for the green check in the Remix console. If Remix warns that gas estimation failed, **cancel**: the constructor argument is wrong.
7. From the console entry, copy the **transaction hash** and **contract address**.
8. Validate (read-only, no keys):
   ```powershell
   Set-Location D:\Social\contracts
   $env:POST_REGISTRY_ADDRESS   = "0x...post registry address..."
   $env:SOCIAL_REGISTRY_ADDRESS = "0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7"
   $env:DEPLOY_TX               = "0x...deployment tx hash..."
   npx.cmd hardhat run scripts/check-post-deployment.ts --network fuji
   ```
   Expect `Linked to the expected SocialRegistry: YES` and `PostRegistry matches expected interface/rules: YES`. It prints the **block number**.
9. Add to the end of `D:\Social\.env.local` and to Vercel, then restart/redeploy:
   ```
   NEXT_PUBLIC_POST_REGISTRY_ADDRESS=0x...
   NEXT_PUBLIC_POST_REGISTRY_DEPLOY_TX=0x...
   NEXT_PUBLIC_POST_REGISTRY_DEPLOY_BLOCK=...
   ```
10. `GET /api/storage/status` should now show `"postsEnabled":true`.
11. **Verification (attempt, separate from deployment):**
    - Option 1: the Remix "Contract Verification" plugin.
    - Option 2: Snowtrace → Verify & Publish, with these settings:
      - the flattened single file, `v0.8.24+commit.e11b9ed9`, optimization 200, EVM shanghai, MIT, contract name `PostRegistry`
      - constructor arguments (ABI-encoded): `0000000000000000000000006c5f6b8dc74eefa9537dca9fab5405e9d719bfc7`

### PostRegistry registry

| Field | Value |
| --- | --- |
| Network | Avalanche Fuji C-Chain (43113) |
| Constructor `socialRegistry_` | `0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7` |
| Address | `0x61b3063114672cC316f72c593B47dE2C79d3D381` |
| Deployment tx | `0xdb2a246e579f8ef2c57640ab5d3a680e7cab32bf1cf2a9d880ee8d01f0a603f0` |
| Block | 61773351 |
| Source verified | Not reported |

---

## BountyEscrow

**Status: DEPLOYED** on 2026-11-28 at `0x91e040e2E990fC99C2e47De106E67292F30e4BE0` (block 61775041). Validated with `check-bounty-deployment.ts`: chain 43113, linked to ORBT `0x2e35…2B9a` and SocialRegistry `0x6C5F…Bfc7`, review period 48 h, page size 50, receipt status success. Details are in `docs/BOUNTIES.md`.

**Constructor arguments (the real deployed contracts, never placeholders):**
- `rewardToken_` = ORBT **`0x2e352d4E8D7ac033E9cf4D799a32DE14B55a2B9a`**
- `socialRegistry_` = **`0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7`**

The constructor rejects wallets and wrong contracts, so a wrong value makes the deployment fail.

1. **Remix:** create `BountyEscrow.flat.sol` with the full contents of `contracts/flattened/BountyEscrow.flat.sol` (OpenZeppelin 5.6.1 inlined).
2. **Compiler:** `0.8.24+commit.e11b9ed9`, EVM **shanghai**, optimization **on, 200 runs**. Compile.
3. **Deploy & Run:** Environment `Injected Provider - Core`; it must show **Custom (43113) network**.
4. **Contract:** **`BountyEscrow - BountyEscrow.flat.sol`**, not `IBountySocialRegistry`, `ReentrancyGuard` or `SafeERC20`.
5. Expand **Deploy**. Set `rewardToken_` = `0x2e352d4E8D7ac033E9cf4D799a32DE14B55a2B9a` and `socialRegistry_` = `0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7`. Click **transact**. If Remix says gas estimation failed, **cancel** and re-check the addresses.
6. Confirm in Core (Fuji, fee in AVAX). Wait for the green check, then copy the **contract address** and **transaction hash**.
7. **Validate** (read-only):
   ```powershell
   Set-Location D:\Social\contracts
   $env:BOUNTY_ESCROW_ADDRESS   = "0x...escrow address..."
   $env:TOKEN_ADDRESS           = "0x2e352d4E8D7ac033E9cf4D799a32DE14B55a2B9a"
   $env:SOCIAL_REGISTRY_ADDRESS = "0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7"
   $env:DEPLOY_TX               = "0x...deployment tx hash..."
   npx.cmd hardhat run scripts/check-bounty-deployment.ts --network fuji
   ```
   Expect `Linked to the expected ORBT token: YES`, `Linked to the expected SocialRegistry: YES` and `BountyEscrow matches expected rules: YES`, plus the block number.
8. Add to `.env.local` and Vercel, then restart:
   ```
   NEXT_PUBLIC_BOUNTY_ESCROW_ADDRESS=0x...
   NEXT_PUBLIC_BOUNTY_ESCROW_DEPLOY_TX=0x...
   NEXT_PUBLIC_BOUNTY_ESCROW_DEPLOY_BLOCK=...
   ```
   `/api/storage/status` should show `"bountiesEnabled":true`.
9. **Verification (optional):**
   - the Remix plugin, or Snowtrace with the flattened file: `v0.8.24+commit.e11b9ed9`, 200 runs, shanghai, MIT, name `BountyEscrow`
   - ABI-encoded constructor args:
   `0000000000000000000000002e352d4e8d7ac033e9cf4d799a32de14b55a2b9a0000000000000000000000006c5f6b8dc74eefa9537dca9fab5405e9d719bfc7`

### BountyEscrow registry

| Field | Value |
| --- | --- |
| Network | Avalanche Fuji C-Chain (43113) |
| Constructor | ORBT `0x2e352d4E8D7ac033E9cf4D799a32DE14B55a2B9a`, SocialRegistry `0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7` |
| Address | `0x91e040e2E990fC99C2e47De106E67292F30e4BE0` |
| Deployment tx | `0x7e81932a629ce780e5c8645fc794c3272e3ba508eeefb52c0b716d1844ce588f` |
| Block | 61775041 |
| Source verified | Not reported |

---

## SocialInteractions

**Status: DEPLOYED** on 2026-11-29 at `0x3414af425BA9E71Ffa6167B20E228F11fa60481B` (tx `0x4e6f99346da8f7f92580eea17406a78d9e41588a6d12a4bb97f11896010854ca`, block 61780589). Validated with `check-interactions-deployment.ts`: chain 43113, linked to SocialRegistry, PostRegistry and BountyEscrow, receipt status success (deployer `0xa47a…7B6B`). Details are in `docs/INTERACTIONS.md`.

**Constructor arguments (the real deployed contracts):**
- `socialRegistry_` = `0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7`
- `postRegistry_` = `0x61b3063114672cC316f72c593B47dE2C79d3D381`
- `bountyEscrow_` = `0x91e040e2E990fC99C2e47De106E67292F30e4BE0`

1. **Remix:** use `contracts/flattened/SocialInteractions.flat.sol`. Compile with `0.8.24+commit.e11b9ed9`, EVM **shanghai**, optimization **on, 200 runs**.
2. **Environment:** `Injected Provider - Core` showing **Custom (43113)**.
3. **Contract:** **`SocialInteractions`**, not one of the `IInteractions…` interfaces.
4. Enter the three addresses above and click **transact**. If gas estimation fails, **cancel** and re-check them.
5. Confirm in Core and copy the address and tx hash.
6. **Validate:**
   ```powershell
   Set-Location D:\Social\contracts
   $env:INTERACTIONS_ADDRESS    = "0x...new address..."
   $env:SOCIAL_REGISTRY_ADDRESS = "0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7"
   $env:POST_REGISTRY_ADDRESS   = "0x61b3063114672cC316f72c593B47dE2C79d3D381"
   $env:BOUNTY_ESCROW_ADDRESS   = "0x91e040e2E990fC99C2e47De106E67292F30e4BE0"
   $env:DEPLOY_TX               = "0x...deployment tx hash..."
   npx.cmd hardhat run scripts/check-interactions-deployment.ts --network fuji
   ```
7. **Configure:** set `NEXT_PUBLIC_SOCIAL_INTERACTIONS_ADDRESS`, `_DEPLOY_TX` and `_DEPLOY_BLOCK`, then restart. `/api/storage/status` should show `"commentsEnabled":true`.
8. **Verification (optional), ABI-encoded constructor args:**
   `0000000000000000000000006c5f6b8dc74eefa9537dca9fab5405e9d719bfc700000000000000000000000061b3063114672cc316f72c593b47de2c79d3d38100000000000000000000000091e040e2e990fc99c2e47de106e67292f30e4be0`
