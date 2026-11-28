"use client";

import Link from "next/link";
import { ImagePlus } from "lucide-react";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import { AuthorPostList } from "@/components/social/AuthorPostList";
import { useDisplayIdentity } from "@/hooks/useDisplayIdentity";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";

/** Home composer entry point: opens the shared composer. */
export function HomeComposerPrompt() {
  const { setComposerOpen } = useWalletUi();
  const wallet = useWalletIdentity();
  const identity = useDisplayIdentity();

  return (
    <button
      type="button"
      onClick={() => setComposerOpen(true)}
      className="flex w-full cursor-pointer items-center gap-3 rounded-[var(--radius-panel)] bg-sidebar px-4 py-3.5 text-left transition-colors duration-150 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ProfileAvatar address={wallet.address} avatarUri={identity.avatarUri} size={38} />
      <span className="min-w-0 flex-1 truncate text-[15px] text-foreground-secondary">What&apos;s happening in your orbit?</span>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-primary-soft" aria-hidden="true">
        <ImagePlus className="h-[18px] w-[18px]" />
      </span>
    </button>
  );
}

/**
 * The connected user's own latest confirmed posts, read from PostRegistry.
 * Explicitly labelled as theirs (this is not the community feed).
 */
export function MyRecentPosts() {
  const wallet = useWalletIdentity();
  const identity = useDisplayIdentity();
  if (!wallet.address || identity.profileState.status !== "registered") return null;

  return (
    <section aria-labelledby="my-recent-posts" className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h2 id="my-recent-posts" className="font-display text-sm font-semibold text-foreground">
          Your latest posts
        </h2>
        <Link href={identity.profileHref} className="font-display text-xs font-medium text-foreground-secondary hover:text-foreground">
          View profile
        </Link>
      </div>
      <AuthorPostList author={wallet.address} isOwn username={identity.username ?? undefined} limit={3} emptyTitle="You haven't posted yet" />
    </section>
  );
}
