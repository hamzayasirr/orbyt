"use client";

import { AlertTriangle } from "lucide-react";
import { BountyProgress, RewardAmount, SETTLE_STEPS, TxPill } from "@/components/bounties/BountyBits";
import { FaucetLink } from "@/components/bounties/CreateBountyDialog";
import { SubmissionContent } from "@/components/bounties/SubmissionContent";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { PostAuthor } from "@/components/social/PostAuthor";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useSettleBounty } from "@/hooks/useBountyActions";
import type { OnChainBounty, OnChainSubmission } from "@/types/bounty";

/**
 * Creator-only settlement: pick a winner (full reward paid by the contract in
 * the same transaction) or refund an expired bounty. Shown only after an
 * explicit confirmation; success only after the receipt and a read-back.
 */
export function SettleDialog({
  bounty,
  submission,
  open,
  onOpenChange,
  onSettled,
}: {
  bounty: OnChainBounty;
  /** Set for winner selection; null for a refund. */
  submission: OnChainSubmission | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSettled: (hash: `0x${string}`) => void;
}) {
  const ui = useWalletUi();
  const flow = useSettleBounty();
  const isRefund = submission === null;

  async function confirm() {
    const result = await flow.settle(
      isRefund ? { action: "refund", bountyId: bounty.id } : { action: "select", bountyId: bounty.id, submissionId: submission.id }
    );
    if (result) {
      flow.reset();
      onOpenChange(false);
      onSettled(result.hash);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && flow.busy) return;
        if (!next && flow.error) flow.reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-[520px]" onInteractOutside={(event) => flow.busy && event.preventDefault()}>
        {flow.stage ? (
          <div>
            <DialogTitle className="mb-5">
              {flow.error ? "Nothing changed yet" : isRefund ? "Refunding your reward" : "Paying the winner"}
            </DialogTitle>
            <DialogDescription className="sr-only">Transaction progress</DialogDescription>
            <BountyProgress steps={SETTLE_STEPS} stage={flow.stage} info={flow.info} error={flow.error} />
            {flow.error ? (
              <div className="mt-6 space-y-3">
                {flow.error.code === "insufficient_funds" ? <FaucetLink /> : null}
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" size="lg" onClick={() => flow.reset()} disabled={flow.hasPending()}>
                    Back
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
              </div>
            ) : null}
          </div>
        ) : (
          <div>
            <DialogTitle>{isRefund ? "Refund the reward?" : "Select this winner?"}</DialogTitle>
            <DialogDescription className="mt-1.5">
              {isRefund
                ? "No winner was selected before the review deadline. The full reward returns to your wallet."
                : "The contract transfers the full reward to this submitter in the same transaction."}
            </DialogDescription>

            {!isRefund ? (
              <div className="mt-5 rounded-[var(--radius-panel)] bg-surface p-4">
                <PostAuthor author={submission.submitter} createdAt={submission.submittedAt} />
                <div className="mt-3 max-h-48 overflow-y-auto">
                  <SubmissionContent uri={submission.metadataURI} />
                </div>
              </div>
            ) : null}

            <div className="mt-4 flex items-center justify-between rounded-[var(--radius-card)] bg-primary-muted/40 px-4 py-3">
              <span className="text-sm text-foreground-secondary">{isRefund ? "Refund to you" : "Paid to winner"}</span>
              <RewardAmount value={bounty.reward} />
            </div>

            {!isRefund ? (
              <p className="mt-4 flex gap-2 rounded-[var(--radius-card)] bg-warning-muted px-3.5 py-2.5 text-xs leading-relaxed text-foreground-secondary">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
                This decision is final. The bounty closes and the payout can&apos;t be undone.
              </p>
            ) : null}

            <div className="mt-6 grid grid-cols-2 gap-2">
              <Button variant="secondary" size="lg" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="lg" onClick={() => void confirm()} disabled={flow.busy}>
                {isRefund ? "Refund reward" : "Select & pay winner"}
              </Button>
            </div>
          </div>
        )}
        {flow.info.hash && flow.stage === "done" ? <TxPill hash={flow.info.hash} /> : null}
      </DialogContent>
    </Dialog>
  );
}
