"use client";

import Link from "next/link";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import { useResolvedProfile } from "@/hooks/useProfileMetadata";
import { useProfileByAddress } from "@/hooks/useSocialRegistry";
import { shortenAddress } from "@/lib/blockchain/format";
import { cn } from "@/lib/utils/cn";

interface ProfileIdentityProps {
  address: `0x${string}`;
  size?: "sm" | "md";
  linked?: boolean;
  className?: string;
}

/**
 * Reusable author/member identity (avatar + display name + @handle) for any
 * wallet address. Intended for future posts, comments, bounties and search.
 * Resolution: SocialRegistry (authoritative) → IPFS metadata (presentation).
 */
export function ProfileIdentity({ address, size = "md", linked = true, className }: ProfileIdentityProps) {
  const lookup = useProfileByAddress(address);
  const resolved = useResolvedProfile(lookup.profile);
  const username = lookup.profile?.username;
  const primary = resolved.displayName ?? (username ? `@${username}` : shortenAddress(address));
  const secondary = username ? (resolved.displayName ? `@${username}` : shortenAddress(address)) : null;

  const content = (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5", className)}>
      <ProfileAvatar address={address} avatarUri={resolved.avatarUri} size={size === "sm" ? 28 : 40} />
      <span className="min-w-0">
        <span className="block truncate font-display text-sm font-semibold text-foreground">{primary}</span>
        {secondary ? <span className="block truncate text-xs text-foreground-secondary">{secondary}</span> : null}
      </span>
    </span>
  );

  return linked && username ? (
    <Link href={`/u/${username}`} className="min-w-0 rounded-[var(--radius-control)] hover:opacity-90">
      {content}
    </Link>
  ) : (
    content
  );
}
