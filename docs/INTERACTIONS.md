# ORBYT Likes, Comments & Replies (Phase 8)

## Contract: `contracts/contracts/SocialInteractions.sol`

Solidity 0.8.24 / shanghai / 200 runs.

- **Constructor:** `(socialRegistry_, postRegistry_, bountyEscrow_)`, all immutable. Each must be a contract answering `hasProfile` / `postExists` / `bountyExists`; otherwise the deploy reverts with `InvalidDependency`. Existing contracts are not modified.
- **No owner, tokens, fees or proxy.**

**Targets:** `ContentType` is `Post` (0), `Bounty` (1) or `Comment` (2), plus an ID. Post #1 and bounty #1 are separate targets.

**A target accepts new likes and comments when:**
- it's a post that exists and isn't hidden
- it's any existing bounty, whatever its status
- it's a comment that exists and isn't hidden

| Function | Rules |
| --- | --- |
| `likeContent(type, id)` | Caller has a profile; the target is interactable; one like per wallet. Emits `ContentLiked`. |
| `unlikeContent(type, id)` | Only if liked; allowed even if the target was hidden since. Can't underflow. Emits `ContentUnliked`. |
| `createComment(type, id, uri, parentCommentId)` | Type is Post or Bounty; caller has a profile; the URI is `ipfs://…` ≤ 256 bytes. When `parentCommentId ≠ 0`, the parent must be visible and on the **same** content. Emits `CommentCreated`. |
| `hideComment(commentId)` | Author only, once. Emits `CommentHidden`. |

**Reads:**
- `getEngagement(type, id, account)` returns (likes, active comments, liked) in one call per card.
- `hasLiked`, `getLikeCount`, `getComment`, `getCommentCount`, `getTopLevelCommentCount`, `getReplyCount`, `isInteractable`.
- `getComments(type, id, offset, limit)` returns top-level comments **newest first**.
- `getReplies(rootId, offset, limit)` returns replies **oldest first**.
- Pages hold at most 50 items and include hidden comments (flagged), so offsets stay stable.

**Threads are one level deep.** A reply to a reply joins the same thread (`threadRootId`) and records whom it answers (`replyToCommentId`). The UI shows this as "Replying to @user".

**Counting:**
- The comment count on posts and bounties is **active top-level comments plus active replies**.
- The reply count is active replies in a thread.
- Hiding a comment decrements both.

**Hiding:**
- **The comment:** hiding flags it. The UI shows "Comment removed" if it has replies, and nothing otherwise.
- **Its replies:** they stay.
- **New activity:** the hidden comment can't receive new likes or replies.
- **Records:** the on-chain record and the IPFS text aren't erased.

## Comment metadata (IPFS, v1)

```json
{ "schemaVersion": 1, "type": "comment", "text": "This is an interesting idea." }
```

- Text only, 1–1,000 characters (code points). Line breaks and emoji are fine; control and bidi characters are rejected.
- Text is rendered as plain text with safe links. Author, parent, thread and time come from the chain, and any such fields in the JSON are dropped.
- Uploaded through `/api/storage/comment-metadata`, which uses the same SIWE session, profile check, rate limits and Pinata as other uploads.

## Frontend

- **Likes:** `LikeButton` / `CommentButton` appear on post cards (feed, profile, post page) and bounty cards (feed, marketplace, bounty page).
- **Discussion:** `Discussion` on `/post/[id]#discussion` and `/bounties/[id]#discussion`, with a composer, newest-first comments, expandable reply threads, comment likes, and an owner menu to remove (with confirmation).
- **Bounty comments are separate from solutions:** they're discussion only and can't be picked as the winner.
- **Reads:** `useEngagement` issues one `getEngagement` per card; calls in the same tick share one batched HTTP request. The query key includes the connected account, so liked states never leak between accounts.
- **After a confirmed transaction**, only the affected queries are invalidated (engagement, comments, replies), not the whole feed.
- **Like and comment flow:** gating (connect / create profile / switch to Fuji), then simulate, fee check, wallet, receipt and read-back:
  - **Pending likes** show a pulsing heart; the count only changes after confirmation.
  - **Retrying a comment** with the same text reuses its upload.
  - **Slow confirmations** keep the real hash and never re-send.

## Deployment

See `docs/DEPLOYMENT.md` → SocialInteractions. The constructor takes the deployed SocialRegistry, PostRegistry and BountyEscrow addresses. Then set `NEXT_PUBLIC_SOCIAL_INTERACTIONS_*`.

## Tests (executed 2026-11-29, local)

- **Contracts:** **88 passing** (79 existing + 9 new), using the real SocialRegistry, PostRegistry, BountyEscrow and ORBT. Coverage:
  - likes: post, bounty and comment likes; unlike and relike; duplicate and invalid unlike
  - counts: separate post #1 / bounty #1; unknown, hidden and unregistered rejections; discussion on completed bounties
  - comments: authorship and timestamp; replies, reply-to-reply threading; invalid, cross-content and hidden parents
  - hiding: preserves replies and blocks likes and replies; unauthorized and duplicate hides
  - counts after hiding, pagination bounds and the 50 cap, events, dependency validation
- **Frontend:** **119 passing** (11 new, mocked):
  - schema rules
  - event decoding (foreign contract and author ignored)
  - like/unlike with read-back; duplicate, unregistered, rejected, wrong-network cases
  - delayed confirmation resumed without re-sending
  - comment with sign-in, retry without re-upload, invalid parent, foreign event, hide and unauthorized hide

**Deployed:** `0x3414af425BA9E71Ffa6167B20E228F11fa60481B` (block 61780589), validated on Fuji. **Not executed live yet:** the two-wallet demo.

## Limitations

- **Every action is a transaction.** Each like, unlike, comment and removal is a Fuji transaction and needs wallet approval plus a little AVAX; there are no gasless likes. Comments also need a one-time gasless sign-in for the upload.
- **Counts in lists are read per card** (batched); there's no indexer or ranking.
- **Threads are one level deep**, and comments are text only.
