import { Suspense } from "react";
import type { Metadata } from "next";
import { PageWorkspace } from "@/components/layout/PageWorkspace";
import { ContextSection } from "@/components/layout/ContextSection";
import { ProfileSkeleton } from "@/components/profile/ProfileSkeleton";
import { PublicProfile } from "@/components/profile/PublicProfile";

export const metadata: Metadata = {
  title: "Profile",
};


function PublicProfileContext() {
  return (
    <ContextSection title="About profiles">
      <div className="space-y-3 text-[13px] leading-relaxed text-foreground-secondary">
        <p>Usernames are registered on Avalanche Fuji and owned by a wallet.</p>
        <p>A wallet proves control of an address, not a real-world identity.</p>
      </div>
    </ContextSection>
  );
}

/** Public profile. Identity is read client-side from SocialRegistry; no wallet needed. */
export default function PublicProfilePage() {
  return (
    <PageWorkspace title="Profile" layoutMode="feed" contextPanel={<PublicProfileContext />}>
      <Suspense fallback={<ProfileSkeleton />}>
        <PublicProfile />
      </Suspense>
    </PageWorkspace>
  );
}
