"use client";

import type { ReactNode } from "react";
import { AlertCircle, Repeat, UserPlus } from "lucide-react";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { ProfileCover } from "@/components/profile/ProfileCover";
import { ProfileSkeleton } from "@/components/profile/ProfileSkeleton";
import { ProfileView } from "@/components/profile/ProfileView";
import { WalletAvatar } from "@/components/wallet/WalletAvatar";
import { ConnectWalletAction } from "@/components/wallet/WalletConnectButton";
import { Button } from "@/components/ui/button";
import { REGISTRY_STATUS_MESSAGE, useMyProfile } from "@/hooks/useSocialRegistry";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";

/** /profile: the connected user's own profile in every possible state. */
export function MyProfile() {
  const state = useMyProfile();
  const identity = useWalletIdentity();
  const { setOnboardingOpen, switchToFuji, isSwitching } = useWalletUi();
  const reconnecting = identity.networkState === "reconnecting" || identity.networkState === "connecting";

  if (reconnecting || state.status === "loading") return <ProfileSkeleton />;

  if (state.status === "registered") return <ProfileView profile={state.profile} isOwn />;

  return (
    <div className="overflow-hidden rounded-[var(--radius-panel)] bg-sidebar">
      <div className="h-32 w-full sm:h-40">
        {identity.address ? (
          <ProfileCover address={identity.address} />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-surface via-surface to-primary-muted" />
        )}
      </div>
      <div className="px-5 pb-7 sm:px-6">
        <span className="-mt-9 inline-block rounded-full border-4 border-sidebar">
          <WalletAvatar address={identity.address} size={72} />
        </span>

        {state.status === "disconnected" ? (
          <Block title="Your profile starts with your wallet" body="Connect a wallet to create or view your profile.">
            <ConnectWalletAction size="md" pill />
          </Block>
        ) : state.status === "unregistered" ? (
          <Block
            title="Create your profile"
            body={`Claim a unique username for ${identity.shortAddress}. It takes one quick transaction.`}
          >
            <Button variant="primary" size="md" pill onClick={() => setOnboardingOpen(true)}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Create profile
            </Button>
          </Block>
        ) : state.status === "unsupported_network" ? (
          <Block title="Switch to Avalanche Fuji" body="Profiles live on Avalanche Fuji. Switch networks to create yours.">
            <Button variant="primary" size="md" pill onClick={switchToFuji} disabled={isSwitching}>
              <Repeat className="h-4 w-4" aria-hidden="true" />
              Switch to Fuji
            </Button>
          </Block>
        ) : state.status === "registry_unavailable" ? (
          <Block
            title="Profiles aren't available yet"
            body={REGISTRY_STATUS_MESSAGE[state.reason as keyof typeof REGISTRY_STATUS_MESSAGE] ?? "Please try again later."}
          />
        ) : (
          <Block title="Couldn't load your profile" body="We couldn't reach Avalanche Fuji. This doesn't mean you have no profile.">
            <Button variant="secondary" size="md" pill onClick={state.retry}>
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              Try again
            </Button>
          </Block>
        )}
      </div>
    </div>
  );
}

function Block({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <div className="mt-4">
      <h2 className="font-display text-xl font-semibold text-foreground">{title}</h2>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-foreground-secondary">{body}</p>
      {children ? <div className="mt-5">{children}</div> : null}
    </div>
  );
}
