"use client";

import { useState } from "react";
import { AlertCircle, Info, Link2, Loader2, Plus, Send, X } from "lucide-react";
import { BOUNTY_LIMITS } from "@/config/bounties";
import { AttachmentField } from "@/components/bounties/AttachmentField";
import { BountyProgress, SUBMIT_STEPS } from "@/components/bounties/BountyBits";
import { FaucetLink, useBountyGate } from "@/components/bounties/CreateBountyDialog";
import { SubmissionBody } from "@/components/bounties/SubmissionContent";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useSubmitSolution } from "@/hooks/useBountyActions";
import { useLocalAttachments } from "@/hooks/useLocalAttachments";
import { useStorageStatus } from "@/hooks/useStorageStatus";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { buildSubmissionMetadata } from "@/lib/bounties/metadata";
import { textLength } from "@/lib/posts/postMetadata";
import type { SubmissionMetadata } from "@/types/bounty";

/**
 * Submit a solution (text, images, links) to a bounty. Content stays in this
 * dialog if anything fails; uploads and a sent transaction are never repeated.
 */
export function SubmitSolutionDialog({
  bountyId,
  bountyTitle,
  open,
  onOpenChange,
  onSubmitted,
}: {
  bountyId: bigint;
  bountyTitle: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitted: () => void;
}) {
  const ui = useWalletUi();
  const wallet = useWalletIdentity();
  const storage = useStorageStatus();
  const gate = useBountyGate();
  const flow = useSubmitSolution();
  const attachments = useLocalAttachments(BOUNTY_LIMITS.maxImages);
  const [text, setText] = useState("");
  const [links, setLinks] = useState<string[]>([""]);
  const [preview, setPreview] = useState<SubmissionMetadata | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const busy = flow.busy;
  const wrongNetwork = wallet.isConnected && !wallet.isSupportedNetwork;

  function close() {
    if (busy) return;
    if (flow.error) flow.reset();
    setPreview(null);
    onOpenChange(false);
  }

  function showPreview() {
    const media = attachments.items.map((item) => ({
      uri: "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi", // placeholder only for local validation; never published
      width: item.width,
      height: item.height,
      mimeType: item.mimeType,
      alt: item.alt,
    }));
    const built = buildSubmissionMetadata({ text, links: links.filter((l) => l.trim()), media });
    if (!built.ok) return setFormError(built.error);
    if (!storage.bountiesEnabled) return setFormError("Uploads for bounties aren't available on this deployment yet.");
    setFormError(null);
    setPreview(built.metadata);
  }

  async function submit() {
    const result = await flow.submit({ bountyId, text, links: links.filter((l) => l.trim()), attachments: attachments.forUpload() });
    if (result) {
      setText("");
      setLinks([""]);
      setPreview(null);
      attachments.clear();
      flow.reset();
      onOpenChange(false);
      onSubmitted();
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent
        className="flex max-w-[600px] flex-col p-0 max-sm:inset-0 max-sm:left-0 max-sm:top-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0"
        onInteractOutside={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        {gate ? (
          <div className="px-6 pb-6 pt-7 text-center">
            {gate.loading ? <Loader2 className="mx-auto mb-4 h-6 w-6 animate-spin text-primary" aria-hidden="true" /> : null}
            <DialogTitle>{gate.title}</DialogTitle>
            <DialogDescription className="mt-1.5">{gate.body}</DialogDescription>
            {gate.action ? <div className="mt-6">{gate.action}</div> : null}
          </div>
        ) : flow.stage ? (
          <div className="px-6 pb-6 pt-7">
            <DialogTitle className="mb-5">{flow.error ? "Your submission wasn't sent" : "Submitting your solution"}</DialogTitle>
            <DialogDescription className="sr-only">Submission progress</DialogDescription>
            <BountyProgress steps={SUBMIT_STEPS} stage={flow.stage} info={flow.info} error={flow.error} />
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
                    <Button variant="primary" size="lg" onClick={() => void submit()}>
                      {flow.error.code === "unconfirmed" ? "Check again" : "Try again"}
                    </Button>
                  )}
                </div>
                <p className="text-xs text-foreground-secondary">Your draft is safe. Anything already uploaded won&apos;t be uploaded again.</p>
              </div>
            ) : null}
          </div>
        ) : preview ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="border-b border-border-subtle px-5 py-4 pr-14">
              <DialogTitle>Preview your submission</DialogTitle>
              <DialogDescription className="mt-0.5 truncate">For: {bountyTitle}</DialogDescription>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <SubmissionBody doc={{ ...preview, media: [] }} full />
              {attachments.items.length > 0 ? (
                <p className="mt-3 text-xs text-foreground-secondary">+ {attachments.items.length} image(s), uploaded when you submit.</p>
              ) : null}
              <PublicNotice />
            </div>
            <div className="grid grid-cols-[auto_1fr] gap-2 border-t border-border-subtle px-5 py-3">
              <Button variant="secondary" size="md" onClick={() => setPreview(null)}>
                Edit
              </Button>
              {wrongNetwork ? (
                <Button variant="primary" size="md" onClick={ui.switchToFuji} disabled={ui.isSwitching}>
                  Switch to Fuji
                </Button>
              ) : (
                <Button variant="primary" size="md" onClick={() => void submit()} disabled={busy}>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Submit solution
                </Button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="border-b border-border-subtle px-5 py-4 pr-14">
              <DialogTitle>Submit a solution</DialogTitle>
              <DialogDescription className="mt-0.5 truncate">For: {bountyTitle}</DialogDescription>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-display text-xs font-semibold text-foreground">Your solution</span>
                  <span className="font-display text-[11px] tabular-nums text-muted">
                    {textLength(text)}/{BOUNTY_LIMITS.maxSubmissionTextLength}
                  </span>
                </div>
                <textarea
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  rows={6}
                  placeholder="Explain your solution, or describe what you're sharing."
                  className="block w-full resize-y rounded-[var(--radius-control)] border border-border bg-surface px-3 py-2.5 text-sm text-foreground placeholder:text-muted focus:border-primary/60 focus:outline-none"
                />
              </div>
              <div>
                <span className="mb-1.5 block font-display text-xs font-semibold text-foreground">Links to your work (optional)</span>
                <div className="space-y-2">
                  {links.map((link, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <Link2 className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                      <input
                        value={link}
                        onChange={(event) => setLinks((current) => current.map((l, i) => (i === index ? event.target.value : l)))}
                        placeholder="https://github.com/you/project"
                        maxLength={BOUNTY_LIMITS.maxLinkLength}
                        className="block w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-primary/60 focus:outline-none"
                      />
                      {links.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => setLinks((current) => current.filter((_, i) => i !== index))}
                          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground-secondary hover:bg-surface-hover"
                          aria-label="Remove link"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
                {links.length < BOUNTY_LIMITS.maxLinks ? (
                  <button
                    type="button"
                    onClick={() => setLinks((current) => [...current, ""])}
                    className="mt-2 inline-flex cursor-pointer items-center gap-1.5 font-display text-xs font-medium text-primary-soft hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add another link
                  </button>
                ) : null}
              </div>
              <div>
                <span className="mb-1.5 block font-display text-xs font-semibold text-foreground">Images (optional)</span>
                <AttachmentField attachments={attachments} max={BOUNTY_LIMITS.maxImages} disabled={busy} />
              </div>
              <PublicNotice />
              {formError ? (
                <p role="alert" className="flex items-start gap-2 rounded-[var(--radius-control)] bg-destructive-muted px-3 py-2 text-xs text-destructive">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {formError}
                </p>
              ) : null}
            </div>
            <div className="flex justify-end border-t border-border-subtle px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <Button variant="primary" size="md" pill onClick={showPreview} disabled={attachments.preparing}>
                Preview
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PublicNotice() {
  return (
    <p className="mt-4 flex gap-2.5 rounded-[var(--radius-card)] bg-surface px-3.5 py-3 text-xs leading-relaxed text-foreground-secondary">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary-soft" aria-hidden="true" />
      <span>
        Submissions are public: they&apos;re published to IPFS and recorded on Avalanche. Submitting doesn&apos;t guarantee a reward; the bounty creator alone
        picks the winner. One submission per wallet, and it can&apos;t be edited.
      </span>
    </p>
  );
}
