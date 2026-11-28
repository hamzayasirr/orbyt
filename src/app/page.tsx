import Link from "next/link";
import { Trophy } from "lucide-react";
import { ContextSection } from "@/components/layout/ContextSection";
import { PageWorkspace } from "@/components/layout/PageWorkspace";
import { FeaturedBounties } from "@/components/bounties/BountyMarketplace";
import { GlobalFeed } from "@/components/social/GlobalFeed";
import { HomeComposerPrompt } from "@/components/social/HomeComposer";
import { WalletSummary } from "@/components/wallet/WalletSummary";

function HomeContextPanel() {
  return (
    <>
      <ContextSection title="Your Wallet">
        <WalletSummary />
      </ContextSection>
      <ContextSection title="Featured Bounties">
        <FeaturedBounties />
        <Link
          href="/bounties"
          className="mt-4 flex items-center justify-center gap-2 rounded-full bg-primary-muted px-4 py-2.5 font-display text-sm font-semibold text-primary-soft transition-colors hover:bg-primary-muted/80"
        >
          <Trophy className="h-4 w-4" aria-hidden="true" />
          Explore the bounty marketplace
        </Link>
      </ContextSection>
    </>
  );
}

/** Home: the global chronological feed of posts and bounties. */
export default function HomePage() {
  return (
    <PageWorkspace title="Home" layoutMode="feed" contextPanel={<HomeContextPanel />}>
      <div className="space-y-4">
        <HomeComposerPrompt />
        <GlobalFeed />
      </div>
    </PageWorkspace>
  );
}
