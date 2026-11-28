"use client";

import { useResolvedProfile } from "@/hooks/useProfileMetadata";
import { useMyProfile } from "@/hooks/useSocialRegistry";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";

/**
 * What to show for the connected account. Priority: IPFS display name →
 * on-chain @username → short wallet address. Never invents a name.
 */
export function useDisplayIdentity() {
  const wallet = useWalletIdentity();
  const profileState = useMyProfile();
  const profile = profileState.status === "registered" ? profileState.profile : null;
  const resolved = useResolvedProfile(profile);
  const username = profile?.username ?? null;

  return {
    profileState,
    username,
    displayName: resolved.displayName,
    avatarUri: resolved.avatarUri,
    primaryLabel: resolved.displayName ?? (username ? `@${username}` : wallet.shortAddress),
    /** @username under a display name, otherwise the short address. */
    secondaryLabel: resolved.displayName && username ? `@${username}` : wallet.shortAddress,
    profileHref: username ? `/u/${username}` : "/profile",
    canCreateProfile: profileState.status === "unregistered",
  };
}
