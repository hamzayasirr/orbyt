"use client";

import { IpfsImage } from "@/components/profile/IpfsImage";
import { WalletAvatar } from "@/components/wallet/WalletAvatar";
import { cn } from "@/lib/utils/cn";

interface ProfileAvatarProps {
  address?: string;
  /** Custom avatar (`ipfs://`) from validated metadata; falls back to the wallet avatar. */
  avatarUri?: string;
  size?: number;
  className?: string;
  alt?: string;
}

/** Custom IPFS avatar with deterministic wallet-avatar fallback. */
export function ProfileAvatar({ address, avatarUri, size = 40, className, alt = "Profile picture" }: ProfileAvatarProps) {
  const fallback = <WalletAvatar address={address} size={size} />;
  if (!avatarUri) return <span className={cn("inline-block shrink-0 rounded-full", className)}>{fallback}</span>;

  return (
    <span
      style={{ width: size, height: size }}
      className={cn("inline-block shrink-0 overflow-hidden rounded-full bg-surface", className)}
    >
      <IpfsImage uri={avatarUri} alt={alt} className="h-full w-full rounded-full" fallback={fallback} />
    </span>
  );
}
