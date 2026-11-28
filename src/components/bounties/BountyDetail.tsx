"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, Check, CheckCircle2, ExternalLink, FileQuestion, Fingerprint, Link2, Loader2, RotateCcw, Send, Sparkles, Trophy } from "lucide-react";
import { getExplorerAddressUrl } from "@/config/chains";
import { BOUNTY_ESCROW, getBountyUrl, parseBountyId, toBountyCategory } from "@/config/bounties";
import { BountyPhaseBadge, EscrowIndicator, RewardAmount, TxPill } from "@/components/bounties/BountyBits";
import { SettleDialog } from "@/components/bounties/SettleDialog";
import { SubmissionContent } from "@/components/bounties/SubmissionContent";
import { SubmitSolutionDialog } from "@/components/bounties/SubmitSolutionDialog";
import { Discussion } from "@/components/interactions/Discussion";
import { LikeButton } from "@/components/interactions/EngagementButtons";
import { CONTENT_TYPE } from "@/config/interactions";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { PostAuthor } from "@/components/social/PostAuthor";
import { PostContent } from "@/components/social/PostContent";
import { PostMediaGrid } from "@/components/social/PostMediaGrid";
import { PostContentSkeleton, PostListSkeleton } from "@/components/social/PostSkeleton";
import { PostUnavailable } from "@/components/social/PostUnavailable";
import { Button } from "@/components/ui/button";
import {
  ESCROW_STATUS_MESSAGE,
  useBountyEventTx,
  useBountyMetadata,
  useBountyRecord,
  useBountySubmissions,
  useMySubmissionId,
  useSubmissionRecord,
} from "@/hooks/useBounties";
import { useCopyToClipboard } from "@/hooks/useCopyToClipboard";
import { formatFullDate, useNowSeconds } from "@/hooks/useNow";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { deriveBountyPhase, formatRemaining } from "@/lib/bounties/chain";
import { shortenAddress } from "@/lib/blockchain/format";
import { resolveIpfsGatewayUrls } from "@/lib/storage/gateway";
import { cn } from "@/lib/utils/cn";
import type { OnChainBounty, OnChainSubmission } from "@/types/bounty";

/** /bounties/[id]: public bounty page; actions depend on the viewer's role. */
export function BountyDetail() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const bountyId = parseBountyId(params?.id);
  const record = useBountyRecord(bountyId);

  const back = (
    <button
      type="button"
      onClick={() => (window.history.length > 1 ? router.back() : router.push("/bounties"))}
      className="mb-3 inline-flex cursor-pointer items-center gap-2 rounded-full px-2 py-1 font-display text-sm font-medium text-foreground-secondary hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Back
    </button>
  );
  const toMarket = (
    <Button variant="secondary" size="md" pill asChild>
      <Link href="/bounties">All bounties</Link>
    </Button>
  );

  let body: ReactNode;
  if (bountyId === null) body = <PostUnavailable icon={FileQuestion} title="Bounty not found" description="That isn't a valid bounty link." action={toMarket} />;
  else if (record.status === "loading") body = <PostListSkeleton count={1} />;
  else if (record.status === "unavailable") body = <PostUnavailable icon={Sparkles} title="Bounties aren't available yet" description={ESCROW_STATUS_MESSAGE[record.reason]} action={toMarket} />;
  else if (record.status === "error")
    body = (
      <PostUnavailable
        icon={AlertCircle}
        title="Couldn't load this bounty"
        description="We couldn't reach Avalanche Fuji. Please try again."
        action={
          <Button variant="secondary" size="md" pill onClick={record.retry}>
            Try again
          </Button>
        }
      />
    );
  else if (record.status === "not_found") body = <PostUnavailable icon={FileQuestion} title="Bounty not found" description={`There's no bounty #${bountyId} yet.`} action={toMarket} />;
  else body = <BountyView bounty={record.bounty} refetch={record.refetch} />;

  return (
    <div>
      {back}
      {body}
    </div>
  );
}

function BountyView({ bounty, refetch }: { bounty: OnChainBounty; refetch: () => void }) {
  const ui = useWalletUi();
  const wallet = useWalletIdentity();
  const now = useNowSeconds();
  const metadata = useBountyMetadata(bounty.metadataURI);
  const doc = metadata.status === "ok" ? metadata.value : null;
  const phase = deriveBountyPhase(bounty, now || bounty.createdAt);
  const isCreator = Boolean(wallet.address && wallet.address.toLowerCase() === bounty.creator.toLowerCase());
  const mine = useMySubmissionId(bounty.id, isCreator ? undefined : wallet.address);
  const submissions = useBountySubmissions(bounty.id);
  const linkCopy = useCopyToClipboard();
  const [submitOpen, setSubmitOpen] = useState(false);
  const [settleTarget, setSettleTarget] = useState<OnChainSubmission | null | undefined>(undefined);
  const [lastTx, setLastTx] = useState<`0x${string}` | null>(null);
  const [showChain, setShowChain] = useState(false);
  const creationTx = useBountyEventTx(bounty, "BountyCreated", showChain);
  const canSelect = isCreator && bounty.status === "open" && (now === 0 || now <= bounty.settlementDeadline);

  const afterChange = () => {
    refetch();
    submissions.refetch();
    mine.refetch();
  };

  return (
    <div className="space-y-4">
      <article className="overflow-hidden rounded-[var(--radius-panel)] bg-sidebar px-4 py-5 sm:px-6">
        <PostAuthor author={bounty.creator} createdAt={bounty.createdAt} size="lg" />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-surface px-2 py-0.5 font-display text-[11px] font-medium text-foreground-secondary">
            {doc ? toBountyCategory(doc.category) : "Bounty"}
          </span>
          <BountyPhaseBadge phase={phase} />
        </div>
        <div className="mt-3">
          {metadata.status === "loading" ? (
            <PostContentSkeleton />
          ) : doc ? (
            <>
              <h1 className="break-words font-display text-2xl font-bold leading-tight tracking-[-0.01em] text-foreground">{doc.title}</h1>
              <PostContent text={doc.description} full className="mt-3" />
              {doc.media.length ? <PostMediaGrid media={doc.media} className="mt-4" /> : null}
            </>
          ) : (
            <p className="rounded-[var(--radius-card)] bg-surface/60 px-3 py-2.5 text-sm text-foreground-secondary">
              This bounty&apos;s details aren&apos;t available right now.{" "}
              {metadata.status === "unavailable" ? (
                <button type="button" onClick={metadata.retry} className="cursor-pointer font-semibold text-foreground hover:underline">
                  Retry
                </button>
              ) : null}{" "}
              The reward, deadlines and status below come from the contract and are still valid.
            </p>
          )}
        </div>

        {/* Reward + timing */}
        <div className="mt-5 rounded-[var(--radius-panel)] bg-surface/70 p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <RewardAmount value={bounty.reward} size="lg" />
              <div className="mt-1">
                <EscrowIndicator phase={phase} />
              </div>
            </div>
            <div className="flex gap-2">
              <LikeButton contentType={CONTENT_TYPE.bounty} contentId={bounty.id} className="border border-border bg-surface" />
              <Button variant="secondary" size="sm" pill onClick={() => void linkCopy.copy(getBountyUrl(bounty.id))}>
                {linkCopy.copied ? <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" /> : <Link2 className="h-3.5 w-3.5" aria-hidden="true" />}
                {linkCopy.copied ? "Copied" : "Share"}
              </Button>
              <Button variant="secondary" size="sm" pill onClick={() => setShowChain((v) => !v)}>
                <Fingerprint className="h-3.5 w-3.5" aria-hidden="true" />
                On-chain
              </Button>
            </div>
          </div>
          <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
            <Stat label="Submissions close" value={formatFullDate(bounty.submissionDeadline)} hint={phase === "accepting" && now ? `in ${formatRemaining(bounty.submissionDeadline - now)}` : undefined} />
            <Stat label="Review deadline" value={formatFullDate(bounty.settlementDeadline)} hint={phase === "under_review" && now ? `in ${formatRemaining(bounty.settlementDeadline - now)}` : undefined} />
            <Stat label="Submissions" value={String(bounty.submissionCount)} />
          </dl>
          {showChain ? (
            <div className="mt-4 space-y-1.5 border-t border-border-subtle pt-3 text-xs text-foreground-secondary">
              <p>
                Bounty #{bounty.id.toString()} on BountyEscrow{" "}
                {BOUNTY_ESCROW.address ? (
                  <a className="font-mono text-primary-soft hover:underline" href={getExplorerAddressUrl(BOUNTY_ESCROW.address)} target="_blank" rel="noopener noreferrer">
                    {shortenAddress(BOUNTY_ESCROW.address)}
                  </a>
                ) : null}{" "}
                · Avalanche Fuji
              </p>
              <p>
                Creation transaction:{" "}
                {creationTx.isLoading ? (
                  <Loader2 className="inline h-3 w-3 animate-spin" aria-hidden="true" />
                ) : creationTx.hash ? (
                  <TxPill hash={creationTx.hash} />
                ) : (
                  "not found. Use the contract link above."
                )}
              </p>
              {resolveIpfsGatewayUrls(bounty.metadataURI)[0] ? (
                <a className="inline-flex items-center gap-1 text-primary-soft hover:underline" href={resolveIpfsGatewayUrls(bounty.metadataURI)[0]} target="_blank" rel="noopener noreferrer">
                  Bounty details on IPFS <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              ) : null}
              <p>The contract holds the reward and enforces deadlines and payout. It doesn&apos;t judge work quality; the creator picks the winner.</p>
            </div>
          ) : null}
        </div>

        {/* Role-specific actions */}
        <div className="mt-4">
          {bounty.status === "completed" ? (
            <WinnerPanel bounty={bounty} />
          ) : bounty.status === "refunded" ? (
            <SettledPanel icon={RotateCcw} title="Reward refunded to the creator" bounty={bounty} kind="BountyRefunded" />
          ) : isCreator ? (
            phase === "refund_available" ? (
              <ActionPanel
                title="Refund available"
                body="The review deadline passed without a winner. You can return the full reward to your wallet."
                action={
                  <Button variant="primary" size="md" pill onClick={() => setSettleTarget(null)}>
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Refund reward
                  </Button>
                }
              />
            ) : (
              <ActionPanel
                title={phase === "accepting" ? "You created this bounty" : "Time to pick a winner"}
                body={
                  phase === "accepting"
                    ? "You can already select a winner below if a submission solves it. Otherwise review after the deadline."
                    : `Submissions are closed. Select a winner before ${formatFullDate(bounty.settlementDeadline)}, or you can refund after that.`
                }
              />
            )
          ) : mine.submissionId && mine.submissionId > BigInt(0) ? (
            <ActionPanel title="You submitted a solution" body="It's listed below. The creator decides the winner; you'll see the result here." icon={CheckCircle2} />
          ) : phase === "accepting" ? (
            <ActionPanel
              title="Got a solution?"
              body="Submit before the deadline. Submitting is free apart from a small network fee."
              action={
                wallet.isConnected ? (
                  <Button variant="primary" size="md" pill onClick={() => setSubmitOpen(true)}>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    Submit solution
                  </Button>
                ) : (
                  <Button variant="primary" size="md" pill onClick={ui.openConnectModal}>
                    Connect to submit
                  </Button>
                )
              }
            />
          ) : (
            <ActionPanel title={phase === "under_review" ? "Under review" : "Submissions closed"} body="This bounty no longer accepts submissions." />
          )}
          {lastTx ? <TxPill hash={lastTx} label="Your transaction" /> : null}
        </div>
      </article>

      {/* Submissions */}
      <section aria-labelledby="bounty-submissions" className="space-y-3">
        <h2 id="bounty-submissions" className="flex items-baseline gap-2 px-1 font-display text-base font-semibold text-foreground">
          Submissions <span className="text-sm font-medium text-foreground-secondary">{bounty.submissionCount}</span>
        </h2>
        {submissions.isLoading ? (
          <PostListSkeleton count={2} />
        ) : submissions.isError ? (
          <PostUnavailable icon={AlertCircle} title="Couldn't load submissions" description="Please try again." action={<Button variant="secondary" size="md" pill onClick={submissions.refetch}>Try again</Button>} />
        ) : submissions.submissions.length === 0 ? (
          <p className="rounded-[var(--radius-panel)] bg-sidebar px-5 py-8 text-center text-sm text-foreground-secondary">No submissions yet.</p>
        ) : (
          <div className="divide-y divide-border-subtle overflow-hidden rounded-[var(--radius-panel)] bg-sidebar">
            {submissions.submissions.map((submission) => (
              <div key={submission.id.toString()} className={cn("px-4 py-4 sm:px-5", bounty.winningSubmissionId === submission.id && "bg-success-muted/30")}>
                <PostAuthor author={submission.submitter} createdAt={submission.submittedAt} />
                <div className="mt-3">
                  <SubmissionContent uri={submission.metadataURI} />
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  {bounty.winningSubmissionId === submission.id ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-success-muted px-2.5 py-1 font-display text-xs font-semibold text-success">
                      <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                      Winner
                    </span>
                  ) : (
                    <span className="text-xs text-muted">Submission #{submission.id.toString()}</span>
                  )}
                  {canSelect ? (
                    <Button variant="soft" size="sm" pill onClick={() => setSettleTarget(submission)}>
                      <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                      Select winner
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
        {submissions.hasMore ? (
          <div className="flex justify-center">
            <Button variant="secondary" size="md" pill onClick={submissions.loadMore} disabled={submissions.isLoadingMore}>
              Load more
            </Button>
          </div>
        ) : null}
      </section>

      <Discussion
        contentType={CONTENT_TYPE.bounty}
        contentId={bounty.id}
        note="Comments are open discussion. Official solutions are sent with Submit solution and are the only entries the creator can pick as the winner."
      />

      <SubmitSolutionDialog
        bountyId={bounty.id}
        bountyTitle={doc?.title ?? `Bounty #${bounty.id}`}
        open={submitOpen}
        onOpenChange={setSubmitOpen}
        onSubmitted={afterChange}
      />
      {settleTarget !== undefined ? (
        <SettleDialog
          bounty={bounty}
          submission={settleTarget}
          open
          onOpenChange={(open) => (open ? null : setSettleTarget(undefined))}
          onSettled={(hash) => {
            setLastTx(hash);
            afterChange();
          }}
        />
      ) : null}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <dt className="text-xs text-foreground-secondary">{label}</dt>
      <dd className="text-foreground">{value}</dd>
      {hint ? <dd className="text-xs text-primary-soft">{hint}</dd> : null}
    </div>
  );
}

function ActionPanel({ title, body, action, icon: Icon = Trophy }: { title: string; body: string; action?: ReactNode; icon?: typeof Trophy }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-border-subtle px-4 py-3">
      <div className="flex min-w-0 items-start gap-3">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary-soft" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-display text-sm font-semibold text-foreground">{title}</p>
          <p className="text-xs leading-relaxed text-foreground-secondary">{body}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

function SettledPanel({ icon: Icon, title, bounty, kind }: { icon: typeof Trophy; title: string; bounty: OnChainBounty; kind: "WinnerSelected" | "BountyRefunded" }) {
  const tx = useBountyEventTx(bounty, kind, true);
  return (
    <div className="rounded-[var(--radius-card)] border border-border-subtle px-4 py-3">
      <p className="flex items-center gap-2 font-display text-sm font-semibold text-foreground">
        <Icon className="h-4 w-4 text-foreground-secondary" aria-hidden="true" />
        {title}
      </p>
      <p className="mt-1 text-xs text-foreground-secondary">
        <RewardAmount value={bounty.reward} className="!text-sm" /> · {bounty.settledAt ? formatFullDate(bounty.settledAt) : ""}
      </p>
      {tx.hash ? <TxPill hash={tx.hash} label={kind === "WinnerSelected" ? "Payout" : "Refund"} /> : tx.isLoading ? <Loader2 className="mt-2 h-3.5 w-3.5 animate-spin text-muted" aria-hidden="true" /> : null}
    </div>
  );
}

function WinnerPanel({ bounty }: { bounty: OnChainBounty }) {
  const winner = useSubmissionRecord(bounty.winningSubmissionId);
  const tx = useBountyEventTx(bounty, "WinnerSelected", true);
  return (
    <div className="rounded-[var(--radius-card)] border border-success/30 bg-success-muted/20 px-4 py-4">
      <p className="flex items-center gap-2 font-display text-sm font-semibold text-success">
        <Trophy className="h-4 w-4" aria-hidden="true" />
        Winner selected · reward paid by the contract
      </p>
      {winner.submission ? (
        <div className="mt-3">
          <PostAuthor author={winner.submission.submitter} createdAt={winner.submission.submittedAt} />
        </div>
      ) : null}
      <p className="mt-3 text-sm text-foreground-secondary">
        Paid <RewardAmount value={bounty.reward} className="!text-base" /> {bounty.settledAt ? `on ${formatFullDate(bounty.settledAt)}` : ""}
      </p>
      {tx.hash ? <TxPill hash={tx.hash} label="Payout" /> : tx.isLoading ? <Loader2 className="mt-2 h-3.5 w-3.5 animate-spin text-muted" aria-hidden="true" /> : null}
    </div>
  );
}
