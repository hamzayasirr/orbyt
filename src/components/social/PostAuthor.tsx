"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatFullDate, formatPostTime, useNowSeconds } from "@/hooks/useNow";
import { useResolvedProfile } from "@/hooks/useProfileMetadata";
import { useProfileByAddress } from "@/hooks/useSocialRegistry";
import { shortenAddress } from "@/lib/blockchain/format";
import { cn } from "@/lib/utils/cn";

/**
 * Post author header: avatar, display name, @username and timestamp. Identity
 * comes from SocialRegistry (authoritative), presentation from the author's
 * IPFS profile metadata. Falls back to the wallet address if needed.
 */
export function PostAuthor({
  author,
  createdAt,
  postHref,
  size = "md",
  menu,
}: {
  author: `0x${string}`;
  createdAt: number;
  postHref?: string;
  size?: "md" | "lg";
  menu?: ReactNode;
}) {
  const lookup = useProfileByAddress(author);
  const resolved = useResolvedProfile(lookup.profile);
  const now = useNowSeconds();
  const username = lookup.profile?.username;
  const profileHref = username ? `/u/${username}` : undefined;
  const name = resolved.displayName ?? (username ? `@${username}` : shortenAddress(author));
  const handle = resolved.displayName && username ? `@${username}` : null;
  const avatarSize = size === "lg" ? 48 : 42;

  const avatar = <ProfileAvatar address={author} avatarUri={resolved.avatarUri} size={avatarSize} alt={name} />;
  const time = (
    <time dateTime={new Date(createdAt * 1000).toISOString()} title={formatFullDate(createdAt)} className="shrink-0">
      {size === "lg" ? formatFullDate(createdAt) : formatPostTime(createdAt, now)}
    </time>
  );

  return (
    <div className="flex items-start gap-3">
      {profileHref ? (
        <Link href={profileHref} onClick={(event) => event.stopPropagation()} className="shrink-0 rounded-full hover:opacity-90">
          {avatar}
        </Link>
      ) : (
        avatar
      )}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          {profileHref ? (
            <Link
              href={profileHref}
              onClick={(event) => event.stopPropagation()}
              className={cn("truncate font-display font-semibold text-foreground hover:underline", size === "lg" ? "text-base" : "text-[15px]")}
            >
              {name}
            </Link>
          ) : (
            <span className={cn("truncate font-display font-semibold text-foreground", size === "lg" ? "text-base" : "text-[15px]")}>{name}</span>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex shrink-0 text-primary-soft/80" aria-label="Registered on Avalanche">
                <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </TooltipTrigger>
            <TooltipContent side="top">Authorship registered on Avalanche</TooltipContent>
          </Tooltip>
        </div>
        <div className="flex min-w-0 items-center gap-1.5 text-[13px] text-foreground-secondary">
          {handle ? <span className="truncate">{handle}</span> : null}
          {handle ? <span aria-hidden="true">·</span> : null}
          {postHref && size !== "lg" ? (
            <Link href={postHref} onClick={(event) => event.stopPropagation()} className="hover:underline">
              {time}
            </Link>
          ) : (
            time
          )}
        </div>
      </div>
      {menu ? <div className="-mr-1.5 -mt-1 shrink-0">{menu}</div> : null}
    </div>
  );
}
