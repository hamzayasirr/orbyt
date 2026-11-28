# ORBYT Posts (Phase 5)

## Architecture

| Concern | Source of truth |
| --- | --- |
| Post ID, author, created/updated time, current content URI, hidden flag | `PostRegistry` on Avalanche Fuji |
| Post text, image references, alt text | Post metadata JSON on public IPFS |
| Post images | Public IPFS (WebP, EXIF stripped) |
| Author identity (username) and profile presentation | `SocialRegistry` + profile metadata on IPFS (Phase 3/4) |
| Upload + pinning | Pinata, through the existing Phase 4 server routes (a centralized dependency for uploading/pinning only) |

There is no database. Drafts are local, unpublished browser data (text only).

## Contract: `contracts/contracts/PostRegistry.sol`

Solidity `0.8.24`, EVM `shanghai`, optimizer 200 runs (same toolchain as the other contracts). No owner/admin, no fees, no token dependency, no proxy.

**Constructor:** `PostRegistry(address socialRegistry_)`. It reverts `InvalidRegistry` when given the zero address, an address with no code, or a contract whose `hasProfile(address)` call fails. Deploy it with the **deployed SocialRegistry address**: `0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7`. SocialRegistry is **not** modified or redeployed. PostRegistry only calls `hasProfile` through a minimal `ISocialRegistry` interface.

| Function | Description |
| --- | --- |
| `createPost(string metadataURI) → uint256 postId` | Author = `msg.sender`, which must have a SocialRegistry profile (`ProfileRequired`). The URI must be `ipfs://…`, ≤ 256 bytes, printable non-space ASCII (`InvalidMetadataURI`; empty is invalid). Emits `PostCreated`. |
| `updatePost(uint256 postId, string metadataURI)` | Author only (`NotPostAuthor`), not hidden (`PostIsHidden`). Author and `createdAt` never change; sets `updatedAt`. Emits `PostUpdated`. Not used by the UI yet. |
| `hidePost(uint256 postId)` | Author only; can't be undone. The record stays readable with `hidden = true`. Emits `PostHidden`. Not used by the UI yet. |
| `getPost(uint256) → PostView` | `{ id, author, metadataURI, createdAt, updatedAt, hidden }`. Reverts `PostNotFound` for unknown IDs. |
| `postExists(uint256) → bool` | True for `1 ≤ id ≤ getPostCount()` (hidden posts still exist). |
| `getPostCount()` | Total posts ever created (= latest ID). |
| `getAuthorPostCount(address)` / `getAuthorActivePostCount(address)` | All posts / non-hidden posts by an author. |
| `getAuthorPosts(address, offset, limit) → PostView[]` | Newest first; `offset` 0 = newest. At most `min(limit, 50)` items; empty past the end. Includes hidden posts (flagged), so offsets stay stable. |
| `getRecentPosts(offset, limit) → PostView[]` | Same, across all authors (highest ID first). Prepared for the Phase 6 feed. |
| `isValidMetadataURI(string)` | The on-chain URI rule. |
| Constants | `FIRST_POST_ID = 1`, `MAX_METADATA_URI_LENGTH = 256`, `MAX_PAGE_SIZE = 50`, `socialRegistry` (immutable). |

**IDs:** IDs are sequential and start at **1**, so ID 0 never exists. They are scoped to this registry contract on Fuji. If more registries are ever supported, post links must include a registry/network identifier.

**Events** (indexed `postId` and `author`):
- `PostCreated(postId, author, metadataURI, createdAt)`
- `PostUpdated(postId, author, metadataURI, updatedAt)`
- `PostHidden(postId, author, hiddenAt)`

**Hiding is not deletion.** The on-chain record and every IPFS copy remain public.

## Content schema (v1)

```json
{
  "schemaVersion": 1,
  "type": "post",
  "text": "Building something exciting on Avalanche.",
  "media": [
    { "type": "image", "uri": "ipfs://bafy…", "alt": "A pink planet against a dark background", "width": 1200, "height": 800, "mimeType": "image/webp" }
  ]
}
```
*(Illustrative, not real published content.)*

- `text`:
  - ≤ **2,000 characters**, counted in Unicode code points (`POST_LIMITS.maxTextLength` in `src/config/posts.ts`)
  - line breaks allowed
  - control and bidi-override characters rejected
- `media`:
  - ≤ **4** images, `type: "image"` only
  - `uri` must be a valid `ipfs://` CID
  - `width`/`height` integers between 1 and 10,000
  - `mimeType` must be webp, jpeg or png
  - optional `alt`, up to 500 characters
- A post needs non-whitespace text **or** at least one image.
- Unknown keys are dropped. `author`, `postId` and `createdAt` in a document are ignored, because they come from the chain.
- Other `schemaVersion` values are `unsupported`; invalid documents are `malformed`. Video, quotes, bounties and similar will be new versions or union members.
- Canonical JSON (fixed key order) is uploaded and compared on read-back.
- Code: `src/lib/posts/postMetadata.ts`, types in `src/types/post.ts`.

## Media

- **Client (`lib/posts/prepareImage.ts`), on selection, no upload:**
  - checks real file type by magic bytes and the 15 MB selection limit
  - decodes the image and downsizes so the longest side is ≤ 2,048 px
  - re-encodes it as WebP (JPEG if WebP isn't available), which also drops EXIF
- **Server (`/api/storage/images`, category `post`):**
  - ≤ 4 MB request
  - magic bytes checked, then a full sharp decode under a 40 MP pixel limit
  - auto-orient, then `fit: inside` 2048×2048 with no upscaling, so proportions are kept
  - WebP ≤ 3 MB output; EXIF/GPS stripped
  - returns the real `width`, `height` and `mimeType`
- One image per request, so a 4-image post makes 4 requests plus 1 metadata upload.

## Upload protection

The image and post-metadata endpoints both require:
- a same-origin `Origin` header
- Upstash and Pinata configured
- a **SIWE session**; the wallet comes from the session, never from the request
- a **SocialRegistry profile**, checked on Fuji
- a configured PostRegistry, otherwise 503 `posts_unavailable`
- durable rate limits: 60 uploads/hour per wallet and 120 per IP, shared with profile uploads (a 4-image post = 5 uploads)

Anyone can still call the contract directly with externally pinned content. These server policies are not blockchain-level moderation.

## Publishing workflow

The flow lives in `lib/posts/publishWorkflow.ts`, which is pure and unit-tested; `hooks/usePublishPost.ts` wires it to the app.

1. **Validate:** text and images locally, plus the live wallet account and Fuji network.
2. **Session:** SIWE sign-in if needed (one gasless signature).
3. **Images:** upload each new image (real XHR progress). Results are cached per attachment ID.
4. **Metadata:** build canonical metadata and upload it, reusing the URI if identical JSON was already uploaded.
5. **Read-back:** verify through public gateways, up to 4 attempts with backoff, that the document matches.
6. **Prepare:**
   - re-check account and network
   - `simulateContract(createPost)`
   - gas and fee estimate
   - AVAX balance ≥ fee, otherwise a faucet link
7. **Approve:** explicit wallet approval.
8. **Confirm:**
   - wait for the receipt
   - decode `PostCreated` **only from the configured registry**, for this author and URI
   - `getPost(id)` at the receipt block must match author, URI and ID
9. **Success:**
   - clear the draft
   - close the composer
   - show the "Post published" toast with **View post** and **Explorer**
   - refresh the author's post queries
   - remember the tx hash locally for the verification panel

**Retries and duplicates:**
- Uploads and the metadata URI survive a rejected or failed transaction, so **Try again** never re-uploads. Changing only alt text re-uploads only the metadata.
- If a submitted transaction can't be confirmed yet (RPC timeout), its real hash is kept and **Check again** resumes receipt tracking. It never re-submits.
- One publication runs at a time per tab (module lock), and there is exactly one composer in the app.
- Account or network changes reset prepared state.
- Nothing is auto-unpinned.

## Reading posts

- `usePostRegistry`: validates bytecode, the constants, and that `socialRegistry()` equals the configured SocialRegistry.
- `usePostRecord(id)`: `postExists` + `getPost`; separates not-found from RPC errors.
- `usePostMetadata(uri)`:
  - approved gateways only
  - 8 s timeout and 32 KB cap
  - at most 4 concurrent fetches
  - cached by URI forever
- `useAuthorPosts(author)`: `getAuthorPosts` in pages of 10, newest first, with **Load more**; hidden posts are filtered out. `getAuthorActivePostCount` gives the profile count.
- Author identity reuses `useProfileByAddress` + `useResolvedProfile`.
- **Independent fallbacks:**
  - unreachable or invalid content shows a notice with Retry, keeping the on-chain record
  - broken images show "Image unavailable"
  - author metadata failure falls back to the username or address
  - one broken post never breaks a list
- Everything works without a wallet.

**Verification panel** (`PostVerification`):
- **Fields:** post ID, author, date, CID (copy), network, registry, publication tx.
- **Publication tx lookup:** the tx is remembered after publishing in this browser. Otherwise it is located with a bounded search (≤ 11 `getBlock` calls, then ≤ 3 `getLogs` calls of 100 blocks filtered by the indexed post ID). If not found, the panel says so and links the registry contract.
- **What it doesn't mean:** the panel says what on-chain registration does **not** mean: that the post is true, original or safe, that the author is a verified person, or that the content is permanent.

## UI

- **Components (`src/components/social/`):**
  - `PostComposerDialog`: global; it also contains `PostPublishedToast`
  - `MediaPreviewGrid`, `PublishingProgress`
  - `PostCard`, `PostAuthor`, `PostContent` (plain text + safe links + Show more), `PostMediaGrid` (1/2/3/4 layouts), `PostMediaViewer` (full-screen, ←/→/Esc, alt text)
  - `PostActions` (Share via Web Share API or copy, Copy link, On-chain) and `PostMenu`
  - `PostVerification`, `PostSkeleton`, `PostUnavailable`, `AuthorPostList`, `HomeComposer`, `PostPage`
- **Entry points:** sidebar **Create a Post**, the home composer prompt and the mobile **+** button all open the same composer (`WalletUiProvider.isComposerOpen`).
- **Composer gating:** the composer handles each case:
  - disconnected: connect prompt
  - no profile: onboarding
  - registry unavailable or post registry unavailable: unavailable notice
  - wrong network: Switch to Fuji
  - no AVAX: faucet link
  - storage disabled: notice
- **First post:** a one-time "Posts are public" notice per wallet.
- **Drafts:**
  - text only, saved per wallet and chain (`orbyt:post-draft:v1:<chain>:<address>`)
  - restored on open, with **Discard draft**
  - closing keeps the text; images can't be saved, so closing with images asks first
- **Routes:**
  - `/post/[id]` (public): back navigation, invalid ID, not found, hidden, RPC error and unavailable states
  - profiles (`/u/[username]`, `/profile`) list real posts with a count
  - home shows the composer prompt plus **"Your latest posts"** (clearly yours, not a feed)
  - the community feed is Phase 6
- **Not built yet:** likes, comments, reposts, bookmarks and tips have no buttons yet (no fake counts).

## Tests (executed 2026-11-28)

- **Contracts:** `npm.cmd test` in `D:\Social\contracts` gives **60 passing** (12 token + 29 SocialRegistry + 19 PostRegistry). PostRegistry coverage:
  - deployment checks (zero address, wallet, non-registry contract)
  - creation, author, IDs from 1, URI, timestamp and event
  - profile requirement, including after registering
  - URI rules: empty, non-ipfs, uppercase, space, non-ASCII, 257 bytes, plus the 256-byte boundary
  - nonexistent IDs
  - author and global pagination, including bounds and the 50 cap
  - multi-author posts
  - update rules: preserved fields, event, unauthorized and hidden cases
  - hide rules: record kept, active count, event, unauthorized, twice
- **Frontend:** `npm.cmd test` in `D:\Social` gives **80 passing** (48 existing + 32 posts). Post coverage:
  - schema: empty, text-only, image-only, mixed, 2,000-character limit with emoji, 4-image limit, bad media, control/bidi characters, unsupported/malformed, spoofed author dropped, canonical JSON
  - safe links: `javascript:`, `data:`, markup and credentials rejected
  - sharp post processing: proportional, no upscaling, EXIF stripped, GIF/HTML/oversize rejected
  - `PostCreated` decoding: foreign contract, author or URI ignored
  - bounded tx search, per-wallet drafts, ID parsing, the concurrency limiter
  - the full publish workflow with **mocked** wallet/RPC/IPFS: success; text-only and image-only; invalid input; sign-in and declined sign-in; upload denial; wrong network, disconnect and account switch; insufficient AVAX; `ProfileRequired`; rejection then retry without re-upload; alt-only change; IPFS read-back retry; reverted tx; delayed confirmation resumed without re-submit; foreign event and mismatched record refused
- On Windows, run both suites from `D:\Social` with an uppercase drive letter.
- **Not executed live:** PostRegistry deployment, a real publish on Fuji, real gateway retrieval of post content and the browser UI flows. See the manual checklist in `docs/PROGRESS.md`.

## Limitations

- **Content and availability:** posts are public and permanent on-chain, and IPFS copies aren't removed by hiding or editing. Availability depends on pinning (Pinata) and public gateways.
- **Abuse:** there is no moderation, spam or Sybil protection beyond profile ownership and upload rate limits.
- **Missing features:** editing and hiding exist in the contract but have no UI yet.
- **Verification panel:** the publication-tx search can miss very old posts beyond its bounds; the panel then links the contract.
