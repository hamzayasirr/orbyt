# ORBYT Social Bounties (Phase 6)

## Architecture

| Data | Where |
| --- | --- |
| Bounty ID, creator, reward, deadlines, status, winner, settlement time | `BountyEscrow` on Avalanche Fuji |
| Submission ID, bounty, submitter, time | `BountyEscrow` |
| Escrowed ORBT | Held by `BountyEscrow` (`totalEscrowed`) |
| Title, description, category, images | Bounty metadata JSON on IPFS (`type: "bounty"`) |
| Submission text, images, links | Submission metadata JSON on IPFS (`type: "bounty-submission"`) |

Bounties are independent of PostRegistry; no post is required. Uploads reuse the existing pipeline:
- the SIWE session
- the `hasProfile` check
- the rate limits (shared 60/h per wallet)
- Pinata via `/api/storage/images` (`category: "bounty"`) and `/api/storage/bounty-metadata`

The server refuses bounty uploads until `NEXT_PUBLIC_BOUNTY_ESCROW_ADDRESS` is set.

## Contract: `contracts/contracts/BountyEscrow.sol`

Solidity 0.8.24 / shanghai / 200 runs, OpenZeppelin 5.6.1 (`SafeERC20`, `ReentrancyGuard`).

**Constructor:** `(address rewardToken_, address socialRegistry_)`, both immutable. It reverts `InvalidToken` / `InvalidRegistry` for a non-contract or a contract that doesn't answer `totalSupply()` / `hasProfile()`.

**No owner, no fees, no proxy, no early cancellation.** Funds leave the contract only:
- through `selectWinner` (to the winner), or
- through `refundExpiredBounty` (to the creator),

and each bounty can be settled only once.

| Function | Rules |
| --- | --- |
| `createBounty(uri, reward, submissionDeadline)` | Caller has a profile; `reward > 0`; the deadline is in the future and ≤ 365 days out; the URI is `ipfs://…` ≤ 256 bytes. Pulls exactly `reward` ORBT via `transferFrom` (allowance needed) and checks the received amount. `settlementDeadline = submissionDeadline + 48 h`. Emits `BountyCreated`. |
| `submitSolution(bountyId, uri)` | The bounty is Open and `now ≤ submissionDeadline`; the caller has a profile, isn't the creator, and hasn't submitted yet (one per wallet). Free apart from gas. Emits `SolutionSubmitted`. |
| `selectWinner(bountyId, submissionId)` | Creator only; Open; `now ≤ settlementDeadline` (allowed before the submission deadline too); the submission must belong to this bounty. The status is set to Completed **before** `safeTransfer(winner, reward)`, so it's atomic and can't double-pay. Emits `WinnerSelected`. |
| `refundExpiredBounty(bountyId)` | Creator only; Open; `now > settlementDeadline`. The status is set to Refunded, then the transfer back. Emits `BountyRefunded`. |

**Reads:**
- bounties: `getBounty`, `bountyExists`, `getBountyCount`, `bountyPhase` (AcceptingSubmissions / UnderReview / RefundAvailable / Completed / Refunded)
- pages, at most 50 per call:
  - `getBounties(offset, limit)` (newest first)
  - `getCreatorBounties(creator, …)` (newest first)
  - `getBountySubmissions(bountyId, …)` (**oldest first**)
  - `getSubmitterSubmissions(submitter, …)` (newest first)
- submissions: `getSubmission`, `getSubmissionId` / `hasSubmitted`, `getWinningSubmission`
- `totalEscrowed`

IDs start at 1.

## Lifecycle (UI)

**Before you start, know two things:**
- Countdowns in the UI are informational only; the contract enforces every rule.
- The contract enforces custody and payout, **not** work quality or fair judging.

1. **Create** (`CreateBountyDialog`, opened from the marketplace **Create Bounty** button or the composer's **Bounty** option):
   - validate the form (balance, deadline 1 h to 90 days)
   - upload images and metadata, then verify on IPFS
   - **approve exactly the reward** in ORBT, only if the allowance is too low
   - simulate, then call `createBounty`
   - decode `BountyCreated` from the configured escrow and read the bounty back (creator, reward, URI, Open)
   - refresh data and navigate to `/bounties/<id>`

   If you approve but then reject creation, **Try again** skips the approval and the uploads.
2. **Submit** (`SubmitSolutionDialog`): text, up to 4 images and up to 5 http(s) links, then preview, upload, `submitSolution`, decode the event and read it back.
3. **Review:** the creator sees all submissions on the bounty page and can **Select winner** (a final confirmation showing the submitter, content, reward and a "final" warning) until the review deadline.
4. **Payout:** the contract pays the full reward in the same transaction. The page then shows the winner, the paid amount and the real payout transaction.
5. **Refund:** after the review deadline with no winner, the creator gets **Refund reward**.

**Transaction safety:**
- Real tx hashes are kept, so a delayed confirmation is resumed ("Check again") and never re-sent.
- Only one flow runs per tab.
- Account or network changes reset any prepared state.

**Marketplace (`/bounties`):**
- **Tabs:** Explore, My Bounties and My Submissions (the outcome is shown as won with the earned amount, not selected, or awaiting).
- **Filters and search:**
  - status (Open by default), category, and a search over titles and descriptions
  - they **apply to loaded results only** (newest first, 12 per page, with Load more), and the UI says so
- **Elsewhere:** home shows a **Featured Bounties** panel listing real open bounties.

**Payout and refund transactions** are remembered locally after acting. Otherwise they're located on-chain with a bounded search around the stored `settledAt`/`createdAt` timestamps.

## Deployment

See `docs/DEPLOYMENT.md` → BountyEscrow. Constructor arguments:
- `rewardToken_` = ORBT `0x2e352d4E8D7ac033E9cf4D799a32DE14B55a2B9a`
- `socialRegistry_` = `0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7`

Then set `NEXT_PUBLIC_BOUNTY_ESCROW_ADDRESS`, `_DEPLOY_TX` and `_DEPLOY_BLOCK`.

## Tests (executed 2026-11-28)

- **Contracts:** `npm.cmd test` in `D:\Social\contracts` gives **79 passing** (12 token + 29 SocialRegistry + 19 PostRegistry + **19 BountyEscrow**), all using the real ORBYTToken and SocialRegistry. BountyEscrow coverage:
  - deployment address checks
  - exact escrow amount and record
  - event emission
  - insufficient allowance or balance, zero reward, past/now/too-far deadlines, bad URIs, unregistered creator
  - submissions: success, duplicate, creator, unregistered, after the deadline (and exactly at it)
  - winner selection:
    - exact payout to the winner and escrow emptied
    - before the deadline and during review
    - non-creator, a submission from another bounty, ID 0 or unknown
    - double payout, refund after payout, submitting after completion
    - after the settlement deadline
  - refunds: early (including exactly at the deadline), success, non-creator, duplicate
  - simultaneous bounties staying financially independent
  - pagination bounds and the 50-item cap
- **Frontend:** `npm.cmd test` in `D:\Social` gives **100 passing** (20 for bounties, mocked wallet/RPC/IPFS). Coverage:
  - schemas and limits; spoofed money fields ignored; safe links only
  - phase derivation and deadline validation
  - `BountyCreated` decoding (foreign contract, creator or URI ignored)
  - create flow:
    - success with an exact-amount approval, and skipping approval when the allowance already suffices
    - errors: invalid input, insufficient ORBT or AVAX, declined approval
    - retries: approve-then-reject retry without re-approving or re-uploading, delayed confirmation resumed without re-sending
    - verification: escrowed amount mismatch and foreign event refused
    - wrong network and account switch
  - submit flow: success, image-only, AlreadySubmitted / SubmissionsClosed / empty
  - settle flow: select, refund, early/late errors, reverted

**Deployed:** `0x91e040e2E990fC99C2e47De106E67292F30e4BE0` (block 61775041), validated on Fuji. **Not executed live yet:** the end-to-end demo below.

## Manual demonstration (after deployment)

1. **Wallet A** (has ORBT and AVAX, has a profile) opens `/bounties` → **Create Bounty**. Fill in the title, description, category, a reward such as 50 ORBT and a deadline. Review, then approve the ORBT allowance (exact amount) and confirm creation.
2. Check Wallet A's ORBT dropped by 50. On the explorer, the BountyEscrow address holds the 50 ORBT. `/bounties` lists the bounty.
3. **Wallet B** (has a profile and AVAX) opens the bounty → **Submit solution** with text, a link and an image → preview → confirm.
4. **Wallet A** reloads the bounty, sees B's submission, clicks **Select winner** → confirm.
5. Check that Wallet B received exactly 50 ORBT and the bounty shows **Completed** with the winner and a **Payout** transaction link.
6. Open the bounty in a private window with no wallet: everything is visible.
7. **Refund path:** create a bounty with a 1-hour deadline. After the deadline plus 48 h, open it as the creator and click **Refund reward**. The ORBT returns and the status shows **Refunded**. The contract's 48 h review window can't be shortened, so this path takes about 49 h to demo live; it's covered by the contract tests.

## Limitations

- **No one-time admin powers:** there are no disputes, partial payouts, multiple winners or cancellations. The creator decides alone, and a creator who never picks a winner can only refund after the review window.
- **Spam:** limited to profile ownership plus upload rate limits; this isn't Sybil resistance. Anyone can call the contract directly with externally pinned metadata.
- **Search:** filters and search cover loaded pages only; there is no indexer.
- **Testnet only:** ORBT is a testnet token with no monetary value.
