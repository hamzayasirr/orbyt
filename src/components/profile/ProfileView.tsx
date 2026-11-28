"use client";

import { useState } from "react";
import {
  BadgeCheck,
  CalendarDays,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Link2,
  PenLine,
  RefreshCw,
} from "lucide-react";
import { getExplorerAddressUrl } from "@/config/chains";
import { EditProfileDialog } from "@/components/profile/EditProfileDialog";
import { IpfsImage } from "@/components/profile/IpfsImage";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import { ProfileCover } from "@/components/profile/ProfileCover";
import { AuthorPostList } from "@/components/social/AuthorPostList";
import { Button } from "@/components/ui/button";
import { useCopyToClipboard } from "@/hooks/useCopyToClipboard";
import { useAuthorPosts } from "@/hooks/usePosts";
import { useResolvedProfile } from "@/hooks/useProfileMetadata";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { shortenAddress } from "@/lib/blockchain/format";
import type { OnChainProfile } from "@/types/profile";

function formatJoined(seconds: number): string {
  return new Date(seconds * 1000).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

function websiteLabel(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.hostname.replace(/^www\./, "")}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    return url;
  }
}

/**
 * Profile header + content area. Identity (owner, @username, join date) comes
 * from SocialRegistry; display name, bio, website and images come from the
 * validated IPFS metadata, each falling back independently. All user text is
 * rendered as plain text.
 */
export function ProfileView({ profile, isOwn }: { profile: OnChainProfile; isOwn: boolean }) {
  const addressCopy = useCopyToClipboard();
  const linkCopy = useCopyToClipboard();
  const wallet = useWalletIdentity();
  const resolved = useResolvedProfile(profile);
  const { metadata, metadataState } = resolved;
  const [editing, setEditing] = useState(false);

  const canEdit = isOwn && wallet.address?.toLowerCase() === profile.owner.toLowerCase();
  const editBlocked = metadataState.status === "loading" || metadataState.status === "unavailable";

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-[var(--radius-panel)] bg-sidebar">
        <div className="relative h-36 w-full sm:h-44">
          <IpfsImage
            uri={resolved.coverUri}
            alt={`Cover photo of @${profile.username}`}
            className="h-full w-full"
            fallback={<ProfileCover address={profile.owner} />}
          />
          {isOwn ? (
            <span className="absolute left-4 top-4 rounded-full bg-background/70 px-2.5 py-1 font-display text-[11px] font-semibold text-foreground backdrop-blur">
              Your profile
            </span>
          ) : null}
        </div>

        <div className="px-5 pb-6 sm:px-6">
          <div className="relative z-10 -mt-10 flex flex-wrap items-end justify-between gap-3">
            <span className="rounded-full border-4 border-sidebar">
              <ProfileAvatar address={profile.owner} avatarUri={resolved.avatarUri} size={84} alt={`@${profile.username}`} />
            </span>
            <div className="flex flex-wrap gap-2">
              {canEdit ? (
                <Button
                  variant="primary"
                  size="sm"
                  pill
                  onClick={() => setEditing(true)}
                  disabled={editBlocked}
                  title={editBlocked ? "Loading your current profile…" : undefined}
                >
                  <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit profile
                </Button>
              ) : null}
              <Button variant="secondary" size="sm" pill onClick={() => void linkCopy.copy(`${window.location.origin}/u/${profile.username}`)}>
                {linkCopy.copied ? <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" /> : <Link2 className="h-3.5 w-3.5" aria-hidden="true" />}
                {linkCopy.copied ? "Link copied" : "Share"}
              </Button>
              <Button variant="secondary" size="sm" pill asChild>
                <a href={getExplorerAddressUrl(profile.owner)} target="_blank" rel="noopener noreferrer">
                  Explorer
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </Button>
            </div>
          </div>

          <div className="mt-4">
            {resolved.displayName ? (
              <>
                <h2 className="break-words font-display text-2xl font-bold tracking-[-0.02em] text-foreground sm:text-[28px]">
                  {resolved.displayName}
                </h2>
                <p className="mt-0.5 break-all font-display text-[15px] font-medium text-foreground-secondary">@{profile.username}</p>
              </>
            ) : (
              <h2 className="break-all font-display text-2xl font-bold tracking-[-0.02em] text-foreground sm:text-[28px]">
                @{profile.username}
              </h2>
            )}

            {metadata?.bio ? (
              <p className="mt-3 max-w-xl whitespace-pre-line break-words text-[15px] leading-relaxed text-foreground">{metadata.bio}</p>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-foreground-secondary">
              {metadata?.website ? (
                <a
                  href={metadata.website}
                  target="_blank"
                  rel="noopener noreferrer nofollow ugc"
                  className="inline-flex max-w-full items-center gap-1.5 text-xs text-primary-soft hover:underline"
                >
                  <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{websiteLabel(metadata.website)}</span>
                </a>
              ) : null}
              <button
                type="button"
                onClick={() => void addressCopy.copy(profile.owner)}
                title={profile.owner}
                className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-xs transition-colors hover:text-foreground"
                aria-label="Copy wallet address"
              >
                {shortenAddress(profile.owner)}
                {addressCopy.copied ? <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              </button>
              <span className="inline-flex items-center gap-1.5 text-xs">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                Joined {formatJoined(profile.registeredAt)}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <p className="inline-flex items-center gap-1.5 rounded-full bg-primary-muted px-2.5 py-1 text-[11px] font-semibold text-primary-soft">
                <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Registered on Avalanche Fuji
              </p>
              <MetadataNotice state={metadataState} isOwn={canEdit} />
            </div>
          </div>
        </div>
      </div>

      <section aria-labelledby="profile-posts" className="space-y-3">
        <ProfilePostsHeading author={profile.owner} />
        <AuthorPostList author={profile.owner} isOwn={canEdit} username={profile.username} />
      </section>

      {canEdit && editing ? (
        <EditProfileDialog open={editing} onOpenChange={setEditing} profile={profile} metadata={metadata} />
      ) : null}
    </div>
  );
}

function MetadataNotice({ state, isOwn }: { state: ReturnType<typeof useResolvedProfile>["metadataState"]; isOwn: boolean }) {
  if (state.status === "unavailable" || state.status === "malformed") {
    return (
      <button
        type="button"
        onClick={state.retry}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-[11px] text-foreground-secondary hover:text-foreground"
      >
        <RefreshCw className="h-3 w-3" aria-hidden="true" />
        {state.status === "unavailable" ? "Profile details unavailable · Retry" : "Profile details couldn't be read · Retry"}
      </button>
    );
  }
  if (state.status === "unsupported" || state.status === "invalid_uri") {
    return (
      <span className="rounded-full bg-surface px-2.5 py-1 text-[11px] text-foreground-secondary">
        {isOwn ? "Profile details need to be re-saved" : "Some profile details can't be shown"}
      </span>
    );
  }
  return null;
}

function ProfilePostsHeading({ author }: { author: `0x${string}` }) {
  const { activeCount } = useAuthorPosts(author);
  return (
    <h3 id="profile-posts" className="flex items-baseline gap-2 px-1 font-display text-base font-semibold text-foreground">
      Posts
      {activeCount !== null ? <span className="text-sm font-medium tabular-nums text-foreground-secondary">{activeCount.toLocaleString()}</span> : null}
    </h3>
  );
}
