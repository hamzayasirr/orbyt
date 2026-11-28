"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, ExternalLink, Loader2, MessageCircle, MoreHorizontal, Trash2 } from "lucide-react";
import { getExplorerAddressUrl } from "@/config/chains";
import { COMMENT_LIMITS, CONTENT_TYPE, SOCIAL_INTERACTIONS } from "@/config/interactions";
import { LikeButton } from "@/components/interactions/EngagementButtons";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import { PostAuthor } from "@/components/social/PostAuthor";
import { PostContent } from "@/components/social/PostContent";
import { PostContentSkeleton } from "@/components/social/PostSkeleton";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useDisplayIdentity } from "@/hooks/useDisplayIdentity";
import {
  useCommentAction,
  useCommentMetadata,
  useCommentRecord,
  useComments,
  useEngagement,
  useHideComment,
  useReplies,
} from "@/hooks/useInteractions";
import { useProfileByAddress } from "@/hooks/useSocialRegistry";
import { useStorageStatus } from "@/hooks/useStorageStatus";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import type { FlowStage } from "@/lib/interactions/workflows";
import { textLength } from "@/lib/posts/postMetadata";
import { shortenAddress } from "@/lib/blockchain/format";
import type { OnChainComment } from "@/lib/interactions/workflows";
import { cn } from "@/lib/utils/cn";

const STAGE_LABEL: Partial<Record<FlowStage, string>> = {
  preparing: "Preparing…",
  authenticating: "Sign the free sign-in message in your wallet…",
  publishing_content: "Publishing…",
  verifying_content: "Publishing…",
  preparing_tx: "Preparing…",
  awaiting_approval: "Confirm in your wallet…",
  submitted: "Confirming…",
  confirming: "Confirming…",
};

/**
 * Public discussion for a post (type 0) or bounty (type 1): newest-first
 * comments, one level of oldest-first replies, likes, and owner-only removal.
 * Reading needs no wallet; participating needs a wallet + profile.
 */
export function Discussion({ contentType, contentId, note }: { contentType: number; contentId: bigint; note?: string }) {
  const engagement = useEngagement(contentType, contentId);
  const list = useComments(contentType, contentId);
  const count = engagement.data?.commentCount ?? 0;
  const visible = list.comments.filter((c) => !c.hidden || c.totalReplies > 0);

  return (
    <section id="discussion" aria-labelledby="discussion-title" className="scroll-mt-20 space-y-3">
      <h2 id="discussion-title" className="flex items-baseline gap-2 px-1 font-display text-base font-semibold text-foreground">
        Comments {engagement.data ? <span className="text-sm font-medium tabular-nums text-foreground-secondary">{count}</span> : null}
      </h2>
      {note ? <p className="px-1 text-xs text-foreground-secondary">{note}</p> : null}

      {list.status !== "ready" && list.status !== "loading" ? (
        <p className="rounded-[var(--radius-panel)] bg-sidebar px-5 py-6 text-center text-sm text-foreground-secondary">
          Comments aren&apos;t available yet. Everything else on this page still works.
        </p>
      ) : (
        <div className="overflow-hidden rounded-[var(--radius-panel)] bg-sidebar">
          <div className="border-b border-border-subtle px-4 py-4 sm:px-5">
            <CommentComposer contentType={contentType} contentId={contentId} parentId={BigInt(0)} threadRootId={BigInt(0)} />
          </div>
          {list.isLoading ? (
            <div className="space-y-4 px-5 py-5">
              <PostContentSkeleton />
              <PostContentSkeleton />
            </div>
          ) : list.isError ? (
            <div className="px-5 py-6 text-center text-sm text-foreground-secondary">
              Couldn&apos;t load comments.{" "}
              <button type="button" onClick={list.refetch} className="cursor-pointer font-semibold text-foreground hover:underline">
                Try again
              </button>
            </div>
          ) : visible.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-foreground-secondary">No comments yet. Start the conversation.</p>
          ) : (
            <ul className="divide-y divide-border-subtle">
              {visible.map((comment) => (
                <li key={comment.id.toString()}>
                  <CommentItem comment={comment} contentType={contentType} contentId={contentId} />
                </li>
              ))}
            </ul>
          )}
          {list.hasMore ? (
            <div className="flex justify-center border-t border-border-subtle py-3">
              <Button variant="ghost" size="sm" pill onClick={list.loadMore} disabled={list.isLoadingMore}>
                {list.isLoadingMore ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                Load more comments
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

function CommentItem({ comment, contentType, contentId, isReply = false }: { comment: OnChainComment; contentType: number; contentId: bigint; isReply?: boolean }) {
  const wallet = useWalletIdentity();
  const [replying, setReplying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const authorProfile = useProfileByAddress(comment.author);
  const rootId = isReply ? comment.threadRootId : comment.id;
  const isOwner = Boolean(wallet.address && wallet.address.toLowerCase() === comment.author.toLowerCase());
  const replyLabel = authorProfile.profile ? `@${authorProfile.profile.username}` : shortenAddress(comment.author);

  return (
    <div className={cn(isReply ? "py-3" : "px-4 py-4 sm:px-5")}>
      {comment.hidden ? (
        <p className="text-sm italic text-muted">Comment removed</p>
      ) : (
        <>
          <PostAuthor author={comment.author} createdAt={comment.createdAt} menu={isOwner ? <CommentMenu comment={comment} contentType={contentType} contentId={contentId} /> : undefined} />
          <div className="mt-2 pl-[54px]">
            {isReply && comment.replyToCommentId !== comment.threadRootId ? <ReplyingTo commentId={comment.replyToCommentId} /> : null}
            <CommentText uri={comment.metadataURI} />
            <div className="-ml-2 mt-1.5 flex items-center gap-1">
              <LikeButton contentType={CONTENT_TYPE.comment} contentId={comment.id} size="sm" />
              <button
                type="button"
                onClick={() => setReplying((v) => !v)}
                className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-2 font-display text-xs font-medium text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Reply
              </button>
            </div>
            {replying ? (
              <div className="mt-2">
                <CommentComposer
                  contentType={contentType}
                  contentId={contentId}
                  parentId={comment.id}
                  threadRootId={rootId}
                  replyingTo={replyLabel}
                  compact
                  onPosted={() => {
                    setReplying(false);
                    setExpanded(true);
                  }}
                />
              </div>
            ) : null}
          </div>
        </>
      )}

      {!isReply && comment.totalReplies > 0 ? (
        <div className={cn(comment.hidden ? "mt-2" : "mt-2 pl-[54px]")}>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="inline-flex cursor-pointer items-center gap-1 font-display text-xs font-semibold text-primary-soft hover:underline"
          >
            {expanded ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
            {expanded ? "Hide replies" : `View ${comment.replyCount} ${comment.replyCount === 1 ? "reply" : "replies"}`}
          </button>
          {expanded ? <ReplyThread rootId={comment.id} contentType={contentType} contentId={contentId} /> : null}
        </div>
      ) : null}
    </div>
  );
}

function ReplyThread({ rootId, contentType, contentId }: { rootId: bigint; contentType: number; contentId: bigint }) {
  const thread = useReplies(rootId, true);
  const visible = thread.replies.filter((r) => !r.hidden);
  return (
    <div className="mt-2 border-l-2 border-border-subtle pl-3 sm:pl-4 motion-safe:animate-[orbyt-fade-in_200ms_ease-out]">
      {thread.isLoading ? (
        <PostContentSkeleton />
      ) : thread.isError ? (
        <button type="button" onClick={thread.refetch} className="cursor-pointer text-xs text-foreground-secondary hover:underline">
          Couldn&apos;t load replies. Retry
        </button>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {visible.map((reply) => (
            <li key={reply.id.toString()}>
              <CommentItem comment={reply} contentType={contentType} contentId={contentId} isReply />
            </li>
          ))}
        </ul>
      )}
      {thread.hasMore ? (
        <button type="button" onClick={thread.loadMore} disabled={thread.isLoadingMore} className="mt-1 cursor-pointer font-display text-xs font-semibold text-primary-soft hover:underline">
          {thread.isLoadingMore ? "Loading…" : "More replies"}
        </button>
      ) : null}
    </div>
  );
}

function ReplyingTo({ commentId }: { commentId: bigint }) {
  const target = useCommentRecord(commentId);
  const profile = useProfileByAddress(target?.author);
  if (!target) return null;
  return <p className="mb-0.5 text-xs text-foreground-secondary">Replying to {profile.profile ? `@${profile.profile.username}` : shortenAddress(target.author)}</p>;
}

function CommentText({ uri }: { uri: string }) {
  const doc = useCommentMetadata(uri);
  if (doc.status === "loading") return <PostContentSkeleton />;
  if (doc.status === "ok") return <PostContent text={doc.value.text} />;
  return (
    <p className="text-xs text-foreground-secondary">
      {doc.status === "unavailable" ? (
        <>
          This comment isn&apos;t reachable right now.{" "}
          <button type="button" onClick={doc.retry} className="cursor-pointer font-semibold text-foreground hover:underline">
            Retry
          </button>
        </>
      ) : (
        "This comment can't be displayed."
      )}
    </p>
  );
}

function CommentMenu({ comment, contentType, contentId }: { comment: OnChainComment; contentType: number; contentId: bigint }) {
  const [confirming, setConfirming] = useState(false);
  const action = useHideComment(contentType, contentId);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="Comment options" className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-foreground-secondary hover:bg-surface-hover hover:text-foreground">
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[220px]">
          <DropdownMenuItem tone="destructive" onSelect={() => setConfirming(true)}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Remove comment
          </DropdownMenuItem>
          {SOCIAL_INTERACTIONS.address ? (
            <DropdownMenuItem asChild>
              <a href={getExplorerAddressUrl(SOCIAL_INTERACTIONS.address)} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                Comment #{comment.id.toString()} on-chain
              </a>
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={confirming} onOpenChange={(open) => !action.busy && setConfirming(open)}>
        <DialogContent className="max-w-[420px]">
          <DialogTitle>Remove this comment?</DialogTitle>
          <DialogDescription className="mt-1.5">
            It will be hidden on ORBYT. Replies stay visible. The on-chain record and the published text on IPFS aren&apos;t erased.
          </DialogDescription>
          {action.error ? <p className="mt-3 text-xs text-destructive">{action.error.message}</p> : null}
          <div className="mt-6 grid grid-cols-2 gap-2">
            <Button variant="secondary" size="lg" onClick={() => setConfirming(false)} disabled={action.busy}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="lg"
              disabled={action.busy}
              onClick={async () => {
                const result = await action.hide(comment.id, comment.threadRootId);
                if (result) setConfirming(false);
              }}
            >
              {action.busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {action.busy ? STAGE_LABEL[action.stage ?? "preparing"] ?? "Working…" : "Remove"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function CommentComposer({
  contentType,
  contentId,
  parentId,
  threadRootId,
  replyingTo,
  compact = false,
  onPosted,
}: {
  contentType: number;
  contentId: bigint;
  parentId: bigint;
  threadRootId: bigint;
  replyingTo?: string;
  compact?: boolean;
  onPosted?: () => void;
}) {
  const ui = useWalletUi();
  const wallet = useWalletIdentity();
  const identity = useDisplayIdentity();
  const storage = useStorageStatus();
  const action = useCommentAction(contentType, contentId);
  const [text, setText] = useState("");
  const length = textLength(text.trim());
  const over = length > COMMENT_LIMITS.maxTextLength;

  if (!wallet.isConnected) {
    return compact ? null : (
      <button type="button" onClick={ui.openConnectModal} className="w-full cursor-pointer rounded-[var(--radius-card)] bg-surface px-4 py-3 text-left text-sm text-foreground-secondary hover:text-foreground">
        Connect your wallet to join the conversation
      </button>
    );
  }
  if (identity.profileState.status === "unregistered") {
    return (
      <button type="button" onClick={() => ui.setOnboardingOpen(true)} className="w-full cursor-pointer rounded-[var(--radius-card)] bg-surface px-4 py-3 text-left text-sm text-foreground-secondary hover:text-foreground">
        Create your profile to comment
      </button>
    );
  }

  async function submit() {
    const result = await action.submit(text, parentId, threadRootId);
    if (result) {
      setText("");
      onPosted?.();
    }
  }

  return (
    <div className="flex gap-3">
      {!compact ? <ProfileAvatar address={wallet.address} avatarUri={identity.avatarUri} size={36} /> : null}
      <div className="min-w-0 flex-1">
        {replyingTo ? <p className="mb-1 text-xs text-foreground-secondary">Replying to {replyingTo}</p> : null}
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={compact ? 2 : 3}
          disabled={action.busy}
          autoFocus={compact}
          placeholder="Join the conversation..."
          aria-label={replyingTo ? `Reply to ${replyingTo}` : "Write a comment"}
          className="block w-full resize-y rounded-[var(--radius-control)] border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-primary/60 focus:outline-none disabled:opacity-60"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span className={cn("font-display text-[11px] tabular-nums", over ? "text-destructive" : "text-muted")}>
            {length}/{COMMENT_LIMITS.maxTextLength}
          </span>
          <div className="flex items-center gap-2">
            {action.busy ? <span className="text-xs text-foreground-secondary">{STAGE_LABEL[action.stage ?? "preparing"] ?? "Working…"}</span> : null}
            {!wallet.isSupportedNetwork ? (
              <Button variant="primary" size="sm" pill onClick={ui.switchToFuji} disabled={ui.isSwitching}>
                Switch to Fuji
              </Button>
            ) : (
              <Button variant="primary" size="sm" pill onClick={() => void submit()} disabled={action.busy || length === 0 || over || !storage.commentsEnabled}>
                {action.busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                {parentId > BigInt(0) ? "Reply" : "Comment"}
              </Button>
            )}
          </div>
        </div>
        {action.error ? <p role="alert" className="mt-2 text-xs text-destructive">{action.error.message}</p> : null}
        {!storage.isLoading && !storage.commentsEnabled ? <p className="mt-2 text-xs text-foreground-secondary">Commenting isn&apos;t enabled on this deployment yet.</p> : null}
      </div>
    </div>
  );
}
