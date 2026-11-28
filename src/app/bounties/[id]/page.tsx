import { Suspense } from "react";
import type { Metadata } from "next";
import { ContextSection } from "@/components/layout/ContextSection";
import { PageWorkspace } from "@/components/layout/PageWorkspace";
import { BountyDetail } from "@/components/bounties/BountyDetail";
import { PostListSkeleton } from "@/components/social/PostSkeleton";

export const metadata: Metadata = {
  title: "Bounty",
};

function BountyRules() {
  return (
    <ContextSection title="Bounty rules">
      <ul className="space-y-2.5 text-[13px] leading-relaxed text-foreground-secondary">
        <li>The reward is held by the BountyEscrow contract on Avalanche Fuji.</li>
        <li>One submission per wallet, before the submission deadline.</li>
        <li>The creator can pick a winner until 48 h after the deadline; the full reward is paid in the same transaction.</li>
        <li>Without a winner by then, only a refund to the creator is possible.</li>
        <li>Countdowns are informational; the contract is the authority.</li>
      </ul>
    </ContextSection>
  );
}

/** Public bounty page (no wallet needed). IDs are scoped to the configured BountyEscrow on Fuji. */
export default function BountyRoute() {
  return (
    <PageWorkspace title="Bounty" layoutMode="feed" contextPanel={<BountyRules />}>
      <Suspense fallback={<PostListSkeleton count={1} />}>
        <BountyDetail />
      </Suspense>
    </PageWorkspace>
  );
}
