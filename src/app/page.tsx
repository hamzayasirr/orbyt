import { Compass } from "lucide-react";
import { ContextSection } from "@/components/layout/ContextSection";
import { PageWorkspace } from "@/components/layout/PageWorkspace";
import { FeedEmptyState } from "@/components/social/FeedEmptyState";
import { HomeComposerPrompt, MyRecentPosts } from "@/components/social/HomeComposer";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WalletSummary } from "@/components/wallet/WalletSummary";
import { FeaturedBounties } from "@/components/bounties/BountyMarketplace";

function HomeContextPanel() {
  return (
    <>
      <ContextSection title="Your Wallet">
        <WalletSummary />
      </ContextSection>
      <ContextSection title="Featured Bounties">
        <FeaturedBounties />
      </ContextSection>
    </>
  );
}

export default function HomePage() {
  return (
    <PageWorkspace
      title="Your Feed"
      description="Posts from people you follow and the wider community."
      layoutMode="feed"
      contextPanel={<HomeContextPanel />}
    >
      <div className="space-y-5">
        <HomeComposerPrompt />

        <MyRecentPosts />

        <Tabs defaultValue="for-you">
          <TabsList variant="pill">
            <TabsTrigger value="for-you" variant="pill">
              For You
            </TabsTrigger>
            <TabsTrigger value="following" variant="pill">
              Following
            </TabsTrigger>
          </TabsList>

          <TabsContent value="for-you">
            <FeedEmptyState />
          </TabsContent>

          <TabsContent value="following">
            <EmptyState
              icon={Compass}
              title="You're not following anyone yet"
              description="When you follow people, their latest posts will appear here in order."
            />
          </TabsContent>
        </Tabs>
      </div>
    </PageWorkspace>
  );
}
