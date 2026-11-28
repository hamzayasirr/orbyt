"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { APP_CONFIG } from "@/config/app";
import { AlertCircle, UserX } from "lucide-react";
import { ProfileSkeleton } from "@/components/profile/ProfileSkeleton";
import { ProfileView } from "@/components/profile/ProfileView";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { REGISTRY_STATUS_MESSAGE, useProfileByUsername } from "@/hooks/useSocialRegistry";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { isCanonicalUsername } from "@/lib/identity/username";

/** /u/[username]: public profile read from SocialRegistry. No wallet needed. */
export function PublicProfile() {
  const params = useParams<{ username: string }>();
  const raw = decodeURIComponent(params?.username ?? "");
  const username = raw.toLowerCase();
  const valid = isCanonicalUsername(username);

  if (!valid) return <NotFound username={raw} />;
  return <ResolvedProfile username={username} />;
}

function ResolvedProfile({ username }: { username: string }) {
  const lookup = useProfileByUsername(username);
  const { address } = useWalletIdentity();

  if (lookup.registryStatus !== "ready" && lookup.registryStatus !== "loading") {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Profiles aren't available yet"
        description={REGISTRY_STATUS_MESSAGE[lookup.registryStatus as keyof typeof REGISTRY_STATUS_MESSAGE]}
      />
    );
  }
  if (lookup.isLoading) return <ProfileSkeleton />;
  if (lookup.isError) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load this profile"
        description="We couldn't reach Avalanche Fuji. Please try again."
        action={
          <Button variant="secondary" size="md" pill onClick={lookup.refetch}>
            Try again
          </Button>
        }
      />
    );
  }
  if (lookup.notFound || !lookup.profile) return <NotFound username={username} />;

  const isOwn = Boolean(address && address.toLowerCase() === lookup.profile.owner.toLowerCase());
  return <ProfileView profile={lookup.profile} isOwn={isOwn} />;
}

function NotFound({ username }: { username: string }) {
  return (
    <EmptyState
      icon={UserX}
      title="Profile not found"
      description={`No one has registered @${username} on ${APP_CONFIG.name} yet.`}
      action={
        <Button variant="secondary" size="md" pill asChild>
          <Link href="/">Back to feed</Link>
        </Button>
      }
    />
  );
}
