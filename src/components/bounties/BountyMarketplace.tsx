"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, Loader2, Plus, Search, Sparkles, Trophy } from "lucide-react";
import { BOUNTY_CATEGORIES, getBountyPath, toBountyCategory } from "@/config/bounties";
import { BountyCard } from "@/components/bounties/BountyCard";
import { BountyPhaseBadge, RewardAmount } from "@/components/bounties/BountyBits";
import { SubmissionContent } from "@/components/bounties/SubmissionContent";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { PostListSkeleton } from "@/components/social/PostSkeleton";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConnectWalletAction } from "@/components/wallet/WalletConnectButton";
import {
  ESCROW_STATUS_MESSAGE,
  useBountyList,
  useBountyMetadata,
  useBountyMetadataMap,
  useBountyRecord,
  useSubmitterSubmissions,
} from "@/hooks/useBounties";
import { formatFullDate, useNowSeconds } from "@/hooks/useNow";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { deriveBountyPhase } from "@/lib/bounties/chain";
import { cn } from "@/lib/utils/cn";
import type { BountyPhase, OnChainBounty, OnChainSubmission } from "@/types/bounty";

type StatusFilter = "open" | "under_review" | "completed" | "all";
const STATUS_FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: "open", label: "Open" },
  { value: "under_review", label: "In review" },
  { value: "completed", label: "Completed" },
  { value: "all", label: "All" },
];

function matchesStatus(phase: BountyPhase, filter: StatusFilter) {
  if (filter === "all") return true;
  if (filter === "open") return phase === "accepting";
  if (filter === "under_review") return phase === "under_review";
  return phase === "completed";
}

/** /bounties: marketplace with Explore, My Bounties and My Submissions. */
export function BountyMarketplace() {
  const { setBountyComposerOpen } = useWalletUi();
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-panel)] bg-sidebar px-5 py-4">
        <div>
          <p className="font-display text-base font-semibold text-foreground">Find opportunities. Get rewarded.</p>
          <p className="text-xs text-foreground-secondary">Rewards are locked in ORBT escrow on Avalanche Fuji and paid by the contract.</p>
        </div>
        <Button variant="primary" size="md" pill onClick={() => setBountyComposerOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create Bounty
        </Button>
      </div>

      <Tabs defaultValue="explore">
        <TabsList variant="pill">
          <TabsTrigger value="explore" variant="pill">
            Explore
          </TabsTrigger>
          <TabsTrigger value="mine" variant="pill">
            My Bounties
          </TabsTrigger>
          <TabsTrigger value="submissions" variant="pill">
            My Submissions
          </TabsTrigger>
        </TabsList>
        <TabsContent value="explore">
          <ExploreTab />
        </TabsContent>
        <TabsContent value="mine">
          <MyBountiesTab />
        </TabsContent>
        <TabsContent value="submissions">
          <MySubmissionsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ExploreTab() {
  const list = useBountyList({ kind: "all" });
  const now = useNowSeconds();
  const [status, setStatus] = useState<StatusFilter>("open");
  const [category, setCategory] = useState<string>("All");
  const [query, setQuery] = useState("");
  const metadata = useBountyMetadataMap(list.bounties);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.bounties.filter((bounty) => {
      if (!matchesStatus(deriveBountyPhase(bounty, now || bounty.createdAt), status)) return false;
      const doc = metadata.get(bounty.id.toString());
      const meta = doc?.status === "ok" ? doc.value : null;
      if (category !== "All" && (!meta || toBountyCategory(meta.category) !== category)) return false;
      if (q && (!meta || !`${meta.title}\n${meta.description}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [list.bounties, metadata, status, category, query, now]);

  if (list.escrowStatus !== "ready" && list.escrowStatus !== "loading") {
    return <EmptyState icon={Sparkles} title="Bounties aren't live yet" description={ESCROW_STATUS_MESSAGE[list.escrowStatus]} />;
  }

  return (
    <div className="space-y-3">
      <div className="space-y-2.5 rounded-[var(--radius-panel)] bg-sidebar p-3">
        <label className="flex items-center gap-2 rounded-full bg-surface px-3.5 py-2">
          <Search className="h-4 w-4 text-muted" aria-hidden="true" />
          <span className="sr-only">Search bounties</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search titles and descriptions"
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted focus:outline-none"
          />
        </label>
        <ChipRow options={STATUS_FILTERS.map((f) => f.value)} labels={Object.fromEntries(STATUS_FILTERS.map((f) => [f.value, f.label]))} value={status} onChange={(v) => setStatus(v as StatusFilter)} />
        <ChipRow options={["All", ...BOUNTY_CATEGORIES]} value={category} onChange={setCategory} />
        <p className="px-1 text-[11px] text-muted">Filters and search apply to the bounties loaded so far (newest first). Load more to look further back.</p>
      </div>

      {list.isLoading ? (
        <PostListSkeleton count={3} />
      ) : list.isError ? (
        <ErrorState retry={list.refetch} />
      ) : list.bounties.length === 0 ? (
        <EmptyState icon={Trophy} title="No bounties yet" description="Be the first to post a task with a reward locked in escrow." />
      ) : visible.length === 0 ? (
        <p className="rounded-[var(--radius-panel)] bg-sidebar px-5 py-8 text-center text-sm text-foreground-secondary">
          No loaded bounties match these filters.{list.hasMore ? " Load more to search older bounties." : ""}
        </p>
      ) : (
        <div className="divide-y divide-border-subtle overflow-hidden rounded-[var(--radius-panel)] bg-sidebar">
          {visible.map((bounty) => (
            <BountyCard key={bounty.id.toString()} bounty={bounty} />
          ))}
        </div>
      )}
      <LoadMore show={list.hasMore} loading={list.isLoadingMore} onClick={list.loadMore} />
    </div>
  );
}

function MyBountiesTab() {
  const wallet = useWalletIdentity();
  const { setBountyComposerOpen } = useWalletUi();
  const list = useBountyList(wallet.address ? { kind: "creator", address: wallet.address } : null);
  if (!wallet.address) return <ConnectPrompt title="Your bounties" />;
  if (list.isLoading) return <PostListSkeleton count={2} />;
  if (list.isError) return <ErrorState retry={list.refetch} />;
  if (list.bounties.length === 0) {
    return (
      <EmptyState
        icon={Trophy}
        title="You haven't created a bounty yet"
        description="Lock an ORBT reward for a task and pick the best submission."
        action={
          <Button variant="primary" size="md" pill onClick={() => setBountyComposerOpen(true)}>
            Create Bounty
          </Button>
        }
      />
    );
  }
  return (
    <div className="space-y-3">
      <div className="divide-y divide-border-subtle overflow-hidden rounded-[var(--radius-panel)] bg-sidebar">
        {list.bounties.map((bounty) => (
          <BountyCard key={bounty.id.toString()} bounty={bounty} />
        ))}
      </div>
      <LoadMore show={list.hasMore} loading={list.isLoadingMore} onClick={list.loadMore} />
    </div>
  );
}

function MySubmissionsTab() {
  const wallet = useWalletIdentity();
  const list = useSubmitterSubmissions(wallet.address);
  if (!wallet.address) return <ConnectPrompt title="Your submissions" />;
  if (list.isLoading) return <PostListSkeleton count={2} />;
  if (list.isError) return <ErrorState retry={list.refetch} />;
  if (list.submissions.length === 0) {
    return <EmptyState icon={Trophy} title="No submissions yet" description="Find an open bounty in Explore and submit your solution." />;
  }
  return (
    <div className="space-y-3">
      <div className="divide-y divide-border-subtle overflow-hidden rounded-[var(--radius-panel)] bg-sidebar">
        {list.submissions.map((submission) => (
          <MySubmissionRow key={submission.id.toString()} submission={submission} />
        ))}
      </div>
      <LoadMore show={list.hasMore} loading={list.isLoadingMore} onClick={list.loadMore} />
    </div>
  );
}

function MySubmissionRow({ submission }: { submission: OnChainSubmission }) {
  const record = useBountyRecord(submission.bountyId);
  const bounty: OnChainBounty | null = record.status === "ok" ? record.bounty : null;
  const meta = useBountyMetadata(bounty?.metadataURI);
  const now = useNowSeconds();
  const phase = bounty ? deriveBountyPhase(bounty, now || bounty.createdAt) : null;
  const won = bounty?.status === "completed" && bounty.winningSubmissionId === submission.id;
  const lost = bounty && (bounty.status === "refunded" || (bounty.status === "completed" && !won));

  return (
    <div className="px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={getBountyPath(submission.bountyId)} className="min-w-0 truncate font-display text-sm font-semibold text-foreground hover:underline">
          {meta.status === "ok" ? meta.value.title : `Bounty #${submission.bountyId}`}
        </Link>
        {phase ? <BountyPhaseBadge phase={phase} /> : null}
      </div>
      <p className="mt-0.5 text-xs text-foreground-secondary">Submitted {formatFullDate(submission.submittedAt)}</p>
      <div className="mt-2 text-sm">
        <SubmissionContent uri={submission.metadataURI} />
      </div>
      <div className="mt-2 text-xs">
        {won && bounty ? (
          <span className="inline-flex items-center gap-1.5 font-semibold text-success">
            <Trophy className="h-3.5 w-3.5" aria-hidden="true" /> You won · earned <RewardAmount value={bounty.reward} className="!text-xs" />
          </span>
        ) : lost ? (
          <span className="text-foreground-secondary">Not selected</span>
        ) : (
          <span className="text-foreground-secondary">Awaiting the creator&apos;s decision</span>
        )}
      </div>
    </div>
  );
}

function ChipRow({ options, value, onChange, labels }: { options: readonly string[]; value: string; onChange: (value: string) => void; labels?: Record<string, string> }) {
  return (
    <div className="scrollbar-none flex gap-1.5 overflow-x-auto">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className={cn(
            "shrink-0 cursor-pointer rounded-full px-3 py-1.5 font-display text-xs font-medium transition-colors",
            value === option ? "bg-primary text-primary-foreground" : "bg-surface text-foreground-secondary hover:text-foreground"
          )}
        >
          {labels?.[option] ?? option}
        </button>
      ))}
    </div>
  );
}

function LoadMore({ show, loading, onClick }: { show: boolean; loading: boolean; onClick: () => void }) {
  if (!show) return null;
  return (
    <div className="flex justify-center">
      <Button variant="secondary" size="md" pill onClick={onClick} disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        Load more
      </Button>
    </div>
  );
}

function ErrorState({ retry }: { retry: () => void }) {
  return (
    <EmptyState
      icon={AlertCircle}
      title="Couldn't load bounties"
      description="We couldn't reach Avalanche Fuji. Please try again."
      action={
        <Button variant="secondary" size="md" pill onClick={retry}>
          Try again
        </Button>
      }
    />
  );
}

function ConnectPrompt({ title }: { title: string }) {
  return <EmptyState icon={Trophy} title={title} description="Connect your wallet to see this." action={<ConnectWalletAction size="md" pill />} />;
}

/** Compact list of real open bounties for side panels. */
export function FeaturedBounties() {
  const list = useBountyList({ kind: "all" });
  const now = useNowSeconds();
  const open = list.bounties.filter((bounty) => deriveBountyPhase(bounty, now || bounty.createdAt) === "accepting").slice(0, 3);
  if (list.escrowStatus !== "ready") return <p className="text-[13px] text-foreground-secondary">Bounties go live once the escrow contract is deployed.</p>;
  if (list.isLoading) return <Loader2 className="h-4 w-4 animate-spin text-muted" aria-hidden="true" />;
  if (open.length === 0) {
    return (
      <p className="text-[13px] text-foreground-secondary">
        No open bounties right now.{" "}
        <Link href="/bounties" className="font-semibold text-primary-soft hover:underline">
          Browse all
        </Link>
      </p>
    );
  }
  return (
    <ul className="space-y-2.5">
      {open.map((bounty) => (
        <FeaturedRow key={bounty.id.toString()} bounty={bounty} />
      ))}
      <li>
        <Link href="/bounties" className="font-display text-xs font-semibold text-primary-soft hover:underline">
          See all bounties
        </Link>
      </li>
    </ul>
  );
}

function FeaturedRow({ bounty }: { bounty: OnChainBounty }) {
  const meta = useBountyMetadata(bounty.metadataURI);
  return (
    <li>
      <Link href={getBountyPath(bounty.id)} className="block rounded-[var(--radius-card)] bg-surface/60 px-3 py-2.5 transition-colors hover:bg-surface">
        <p className="truncate font-display text-[13px] font-semibold text-foreground">{meta.status === "ok" ? meta.value.title : `Bounty #${bounty.id}`}</p>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <RewardAmount value={bounty.reward} className="!text-sm" />
          <span className="text-[11px] text-foreground-secondary">{bounty.submissionCount} submitted</span>
        </div>
      </Link>
    </li>
  );
}
