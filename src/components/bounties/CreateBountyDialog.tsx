"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { parseUnits } from "viem";
import { AlertCircle, ExternalLink, Info, Loader2, Trophy, UserPlus, Wallet } from "lucide-react";
import { ACTIVE_CHAIN } from "@/config/chains";
import { BOUNTY_CATEGORIES, BOUNTY_ESCROW, BOUNTY_LIMITS, getBountyPath } from "@/config/bounties";
import { ORBYT_TOKEN } from "@/config/token";
import { AttachmentField } from "@/components/bounties/AttachmentField";
import { BountyProgress, CREATE_STEPS, RewardAmount } from "@/components/bounties/BountyBits";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useCreateBounty } from "@/hooks/useBountyActions";
import { ESCROW_STATUS_MESSAGE, useBountyEscrow } from "@/hooks/useBounties";
import { useLocalAttachments } from "@/hooks/useLocalAttachments";
import { useOrbtBalance } from "@/hooks/useOrbytToken";
import { useMyProfile } from "@/hooks/useSocialRegistry";
import { useStorageStatus } from "@/hooks/useStorageStatus";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { buildBountyMetadata } from "@/lib/bounties/metadata";
import { validateBountyTiming } from "@/lib/bounties/workflows";
import { formatTokenAmount } from "@/lib/blockchain/format";
import { textLength } from "@/lib/posts/postMetadata";
import { cn } from "@/lib/utils/cn";

const REWARD_PATTERN = /^\d{1,12}(\.\d{1,18})?$/;
/** Current Unix time; only called from event handlers. */
const unixNow = () => Math.floor(Date.now() / 1000);
const fieldClass =
  "block w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 py-2.5 text-sm text-foreground placeholder:text-muted focus:border-primary/60 focus:outline-none disabled:opacity-60";

function toLocalInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function parseRewardInput(value: string): bigint | null {
  const trimmed = value.trim();
  if (!REWARD_PATTERN.test(trimmed)) return null;
  const amount = parseUnits(trimmed, ORBYT_TOKEN.decimals);
  return amount > BigInt(0) ? amount : null;
}

/** Shared eligibility gate for bounty write dialogs. */
export function useBountyGate(): { title: string; body: string; action?: ReactNode; loading?: boolean } | null {
  const ui = useWalletUi();
  const wallet = useWalletIdentity();
  const profile = useMyProfile();
  const escrow = useBountyEscrow();
  if (!wallet.isConnected) {
    return {
      title: "Connect your wallet",
      body: "Bounties are funded and paid in ORBT from your wallet. Anyone can browse without one.",
      action: (
        <Button variant="primary" size="lg" className="w-full" onClick={ui.openConnectModal}>
          <Wallet className="h-4 w-4" aria-hidden="true" />
          Connect wallet
        </Button>
      ),
    };
  }
  if (profile.status === "loading" || escrow.status === "loading") return { title: "Getting ready…", body: "Checking Avalanche Fuji.", loading: true };
  if (escrow.status !== "ready") return { title: "Bounties aren't available yet", body: ESCROW_STATUS_MESSAGE[escrow.status] };
  if (profile.status === "unregistered" || profile.status === "unsupported_network") {
    return {
      title: "Create your profile first",
      body: "Bounties and submissions are linked to your ORBYT username.",
      action: (
        <Button variant="primary" size="lg" className="w-full" onClick={() => ui.setOnboardingOpen(true)}>
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Create profile
        </Button>
      ),
    };
  }
  if (profile.status !== "registered") return { title: "Couldn't load your profile", body: "Please try again in a moment." };
  return null;
}

/**
 * App-wide Create Bounty dialog (marketplace button and the composer's
 * "Bounty" option). Reward custody is enforced by BountyEscrow; this UI only
 * prepares and explains each real transaction.
 */
export function CreateBountyDialog() {
  const router = useRouter();
  const ui = useWalletUi();
  const { isBountyComposerOpen: open, setBountyComposerOpen: setOpen } = ui;
  const wallet = useWalletIdentity();
  const orbt = useOrbtBalance();
  const storage = useStorageStatus();
  const gate = useBountyGate();
  const flow = useCreateBounty();
  const attachments = useLocalAttachments(BOUNTY_LIMITS.maxImages);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>(BOUNTY_CATEGORIES[0]);
  const [reward, setReward] = useState("");
  const [deadline, setDeadline] = useState("");
  const [step, setStep] = useState<"form" | "review">("form");
  const [formError, setFormError] = useState<string | null>(null);

  // Default deadline: 7 days from when the dialog first opens.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initialise a time-based default once opened
    if (open && !deadline) setDeadline(toLocalInput(Date.now() + 7 * 24 * 3600 * 1000));
  }, [open, deadline]);

  const busy = flow.busy;
  const rewardValue = parseRewardInput(reward);
  const deadlineSeconds = deadline ? Math.floor(new Date(deadline).getTime() / 1000) : 0;
  const wrongNetwork = wallet.isConnected && !wallet.isSupportedNetwork;

  function resetForm() {
    setTitle("");
    setDescription("");
    setCategory(BOUNTY_CATEGORIES[0]);
    setReward("");
    setDeadline("");
    setStep("form");
    setFormError(null);
    attachments.clear();
    flow.reset();
    flow.clearPrepared();
  }

  function requestClose() {
    if (busy) return;
    if (flow.error) flow.reset();
    setOpen(false);
  }

  function review() {
    const now = unixNow();
    const draft = buildBountyMetadata({ title, description, category, media: [] });
    if (!draft.ok) return setFormError(draft.error);
    if (!rewardValue) return setFormError("Enter a reward greater than 0 (up to 18 decimals).");
    if (orbt.value !== undefined && rewardValue > orbt.value) return setFormError("The reward is more than your ORBT balance.");
    const timing = validateBountyTiming(deadlineSeconds, now);
    if (timing) return setFormError(timing);
    if (!storage.bountiesEnabled) return setFormError("Uploads for bounties aren't available on this deployment yet.");
    setFormError(null);
    setStep("review");
  }

  async function confirm() {
    if (!rewardValue) return;
    const result = await flow.create({
      title,
      description,
      category,
      attachments: attachments.forUpload(),
      reward: rewardValue,
      submissionDeadline: deadlineSeconds,
      now: unixNow(),
    });
    if (result) {
      resetForm();
      setOpen(false);
      router.push(getBountyPath(result.bountyId));
    }
  }

  const settlement = deadlineSeconds ? deadlineSeconds + BOUNTY_ESCROW.reviewPeriodSeconds : 0;
  const fmt = (seconds: number) => new Date(seconds * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : requestClose())}>
      <DialogContent
        className="flex max-w-[600px] flex-col p-0 max-sm:inset-0 max-sm:left-0 max-sm:top-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0"
        onInteractOutside={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        {gate ? (
          <div className="px-6 pb-6 pt-7 text-center">
            <span className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-primary-muted text-primary-soft">
              {gate.loading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Trophy className="h-5 w-5" aria-hidden="true" />}
            </span>
            <DialogTitle>{gate.title}</DialogTitle>
            <DialogDescription className="mt-1.5">{gate.body}</DialogDescription>
            {gate.action ? <div className="mt-6">{gate.action}</div> : null}
          </div>
        ) : flow.stage ? (
          <div className="px-6 pb-6 pt-7">
            <DialogTitle className="mb-5">{flow.error ? "Your bounty wasn't created" : "Creating your bounty"}</DialogTitle>
            <DialogDescription className="sr-only">Bounty creation progress</DialogDescription>
            <BountyProgress steps={CREATE_STEPS} stage={flow.stage} info={flow.info} error={flow.error} />
            {flow.error ? (
              <div className="mt-6 space-y-3">
                {flow.error.code === "insufficient_funds" ? <FaucetLink /> : null}
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" size="lg" onClick={() => flow.reset()} disabled={flow.hasPending()}>
                    Back to editing
                  </Button>
                  {flow.error.code === "wrong_network" ? (
                    <Button variant="primary" size="lg" onClick={ui.switchToFuji} disabled={ui.isSwitching}>
                      Switch to Fuji
                    </Button>
                  ) : (
                    <Button variant="primary" size="lg" onClick={() => void confirm()}>
                      {flow.error.code === "unconfirmed" ? "Check again" : "Try again"}
                    </Button>
                  )}
                </div>
                <p className="text-xs text-foreground-secondary">
                  No bounty exists until the creation transaction confirms. Anything already uploaded or approved won&apos;t be repeated.
                </p>
              </div>
            ) : null}
          </div>
        ) : step === "review" && rewardValue ? (
          <div className="px-6 pb-6 pt-7">
            <DialogTitle>Review and lock the reward</DialogTitle>
            <DialogDescription className="mt-1">Check everything. The reward is locked in escrow when you confirm.</DialogDescription>
            <div className="mt-5 rounded-[var(--radius-panel)] bg-surface p-4">
              <p className="font-display text-base font-semibold text-foreground">{title.trim()}</p>
              <p className="mt-0.5 text-xs text-foreground-secondary">{category}</p>
              <div className="mt-4">
                <RewardAmount value={rewardValue} size="lg" />
                <p className="mt-1 text-xs text-foreground-secondary">will leave your wallet and be held by the BountyEscrow contract</p>
              </div>
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              <Row label="Submissions close">{fmt(deadlineSeconds)}</Row>
              <Row label="Review deadline">{fmt(settlement)}</Row>
              <Row label="Your ORBT after">{orbt.value !== undefined ? `${formatTokenAmount(orbt.value - rewardValue, 18, 4)} ORBT` : "—"}</Row>
            </dl>
            <Rules />
            <div className="mt-6 grid grid-cols-[auto_1fr] gap-2">
              <Button variant="secondary" size="lg" onClick={() => setStep("form")}>
                Back
              </Button>
              <Button variant="primary" size="lg" onClick={() => void confirm()} disabled={busy || wrongNetwork}>
                Lock {formatTokenAmount(rewardValue, 18, 4)} ORBT &amp; create
              </Button>
            </div>
            <p className="mt-3 text-center text-[11px] text-foreground-secondary">
              Your wallet may ask for two approvals: an ORBT allowance for exactly this amount, then the bounty creation.
            </p>
          </div>
        ) : (
          <>
            <div className="border-b border-border-subtle px-5 py-4 pr-14">
              <DialogTitle>Create a bounty</DialogTitle>
              <DialogDescription className="mt-0.5">Post a task, lock an ORBT reward, pick the best submission.</DialogDescription>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <Field label="Title" counter={`${textLength(title)}/${BOUNTY_LIMITS.maxTitleLength}`}>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={BOUNTY_LIMITS.maxTitleLength * 2}
                  placeholder="Design a logo for my startup"
                  className={fieldClass}
                />
              </Field>
              <Field label="Description" counter={`${textLength(description)}/${BOUNTY_LIMITS.maxDescriptionLength}`}>
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={5}
                  placeholder="What needs to be done, what a great submission looks like, and any requirements."
                  className={cn(fieldClass, "resize-y")}
                />
              </Field>
              <Field label="Category">
                <div className="flex flex-wrap gap-1.5">
                  {BOUNTY_CATEGORIES.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setCategory(item)}
                      className={cn(
                        "cursor-pointer rounded-full px-3 py-1.5 font-display text-xs font-medium transition-colors",
                        category === item ? "bg-primary text-primary-foreground" : "bg-surface text-foreground-secondary hover:text-foreground"
                      )}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Reward (ORBT)">
                  <input value={reward} onChange={(event) => setReward(event.target.value)} inputMode="decimal" placeholder="100" className={cn(fieldClass, "tabular-nums")} />
                  <p className="mt-1 text-[11px] text-foreground-secondary">
                    Balance: {orbt.formatted ?? "—"} ORBT · {wallet.balance.formatted ?? "—"} AVAX
                  </p>
                </Field>
                <Field label="Submission deadline">
                  <input type="datetime-local" value={deadline} onChange={(event) => setDeadline(event.target.value)} className={fieldClass} />
                  {deadlineSeconds ? <p className="mt-1 text-[11px] text-foreground-secondary">Review until {fmt(settlement)}</p> : null}
                </Field>
              </div>
              <Field label="Images (optional)">
                <AttachmentField attachments={attachments} max={BOUNTY_LIMITS.maxImages} disabled={busy} />
              </Field>
              <Rules />
              {wallet.balance.isZero ? (
                <Notice>
                  You need test AVAX for network fees. <FaucetLink inline />
                </Notice>
              ) : null}
              {formError ? (
                <p role="alert" className="flex items-start gap-2 rounded-[var(--radius-control)] bg-destructive-muted px-3 py-2 text-xs text-destructive">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {formError}
                </p>
              ) : null}
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border-subtle px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <span className="text-xs text-foreground-secondary">
                {rewardValue ? (
                  <>
                    Locks <span className="font-semibold text-primary-soft">{formatTokenAmount(rewardValue, 18, 4)} ORBT</span>
                  </>
                ) : (
                  "Reward is locked on creation"
                )}
              </span>
              {wrongNetwork ? (
                <Button variant="primary" size="md" pill onClick={ui.switchToFuji} disabled={ui.isSwitching}>
                  Switch to Fuji
                </Button>
              ) : (
                <Button variant="primary" size="md" pill onClick={review} disabled={attachments.preparing}>
                  Review bounty
                </Button>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, counter, children }: { label: string; counter?: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="font-display text-xs font-semibold text-foreground">{label}</span>
        {counter ? <span className="font-display text-[11px] tabular-nums text-muted">{counter}</span> : null}
      </div>
      {children}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-foreground-secondary">{label}</dt>
      <dd className="text-right text-foreground">{children}</dd>
    </div>
  );
}

export function Rules() {
  return (
    <div className="mt-4 flex gap-2.5 rounded-[var(--radius-card)] bg-surface px-3.5 py-3 text-xs leading-relaxed text-foreground-secondary">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary-soft" aria-hidden="true" />
      <div className="space-y-1">
        <p>
          <span className="font-semibold text-foreground">How escrow works:</span> the reward is locked in the BountyEscrow contract. You can pick a winner any time
          until 48 hours after the submission deadline; the full reward goes to them in the same transaction. That choice is final.
        </p>
        <p>If you don&apos;t pick a winner by then, you can refund the reward to yourself. Funded bounties can&apos;t be cancelled early.</p>
        <p>Escrow enforces custody and payout rules, not work quality. You alone choose the winner.</p>
      </div>
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2 rounded-[var(--radius-card)] bg-warning-muted px-3.5 py-2.5 text-xs leading-relaxed text-foreground-secondary">
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export function FaucetLink({ inline = false }: { inline?: boolean }) {
  return (
    <a
      href={ACTIVE_CHAIN.faucetUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("items-center gap-1 text-primary-soft hover:underline", inline ? "inline-flex font-semibold" : "inline-flex text-sm")}
    >
      Get test AVAX from the Fuji faucet
      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
    </a>
  );
}
