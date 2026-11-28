import type { Metadata } from "next";
import { ContextSection } from "@/components/layout/ContextSection";
import { PageWorkspace } from "@/components/layout/PageWorkspace";
import { MyProfile } from "@/components/profile/MyProfile";

export const metadata: Metadata = {
  title: "Profile",
};

function ProfileContextPanel() {
  return (
    <ContextSection title="Your Identity">
      <div className="space-y-3 text-[13px] leading-relaxed text-foreground-secondary">
        <p>Your username is registered on Avalanche Fuji and controlled only by your wallet.</p>
        <p>Usernames and wallet addresses are public. Don&apos;t put personal information in your username.</p>
        <p>Display names, bios and photos are coming soon.</p>
      </div>
    </ContextSection>
  );
}

export default function ProfilePage() {
  return (
    <PageWorkspace
      title="Profile"
      description="Your wallet-owned identity."
      layoutMode="feed"
      contextPanel={<ProfileContextPanel />}
    >
      <MyProfile />
    </PageWorkspace>
  );
}
