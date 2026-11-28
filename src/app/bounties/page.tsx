import type { Metadata } from "next";
import { ContextSection } from "@/components/layout/ContextSection";
import { PageWorkspace } from "@/components/layout/PageWorkspace";
import { BountyMarketplace } from "@/components/bounties/BountyMarketplace";

export const metadata: Metadata = {
  title: "Bounties",
};

const ESCROW_STEPS = [
  { step: "01", title: "Reward locked", detail: "The creator locks an ORBT reward in the BountyEscrow contract." },
  { step: "02", title: "Submissions", detail: "Anyone with a profile can submit once before the submission deadline." },
  { step: "03", title: "Winner paid", detail: "The creator picks a winner up to 48 h after the deadline. The contract pays the full reward instantly." },
  { step: "04", title: "Refund", detail: "No winner by the review deadline? The creator can refund the reward. No early cancellations." },
] as const;

function BountyContextPanel() {
  return (
    <ContextSection title="How escrow works">
      <ol className="space-y-4">
        {ESCROW_STEPS.map((item) => (
          <li key={item.step} className="flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-muted font-display text-xs font-semibold text-primary-soft">
              {item.step}
            </span>
            <div className="text-[13px]">
              <p className="font-display font-semibold text-foreground">{item.title}</p>
              <p className="mt-0.5 leading-relaxed text-foreground-secondary">{item.detail}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-[12px] leading-relaxed text-muted">The contract enforces custody and payout rules. It doesn&apos;t judge work quality; the creator chooses the winner.</p>
    </ContextSection>
  );
}

export default function BountiesPage() {
  return (
    <PageWorkspace title="Bounties" description="Find opportunities. Get rewarded." layoutMode="feed" contextPanel={<BountyContextPanel />}>
      <BountyMarketplace />
    </PageWorkspace>
  );
}
