"use client";

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type ReactNode } from "react";
import Link from "next/link";
import { AlertCircle, ExternalLink, ImagePlus, Info, Loader2, PenSquare, Trophy, UserPlus, Wallet } from "lucide-react";
import { ACTIVE_CHAIN, getExplorerTxUrl } from "@/config/chains";
import { getPostPath, POST_LIMITS, POST_REGISTRY } from "@/config/posts";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import { MediaPreviewGrid, type LocalAttachment } from "@/components/social/MediaPreviewGrid";
import { PublishingProgress } from "@/components/social/PublishingProgress";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useDisplayIdentity } from "@/hooks/useDisplayIdentity";
import { POST_REGISTRY_STATUS_MESSAGE, usePostRegistry } from "@/hooks/usePosts";
import { usePublishPost } from "@/hooks/usePublishPost";
import { REGISTRY_STATUS_MESSAGE } from "@/hooks/useSocialRegistry";
import { useStorageStatus } from "@/hooks/useStorageStatus";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { clearDraft, hasSeenPublishNotice, loadDraft, saveDraft } from "@/lib/posts/drafts";
import { normalizePostText, textLength, validateComposerInput } from "@/lib/posts/postMetadata";
import { PREPARE_IMAGE_MESSAGE, preparePostImage } from "@/lib/posts/prepareImage";
import { SUPPORTED_IMAGE_TYPES } from "@/lib/storage/media";
import { cn } from "@/lib/utils/cn";

const DRAFT_CHAIN = POST_REGISTRY.chainId;

/**
 * The single app-wide post composer (mounted once in BlockchainProvider and
 * opened from the sidebar, home and mobile entry points). Text drafts are
 * saved per wallet; images stay in memory and only upload on Publish.
 */
export function PostComposerDialog() {
  const ui = useWalletUi();
  const { isComposerOpen, setComposerOpen } = ui;
  const wallet = useWalletIdentity();
  const identity = useDisplayIdentity();
  const postRegistry = usePostRegistry();
  const storage = useStorageStatus();
  const publisher = usePublishPost();

  const [text, setText] = useState("");
  const [attachments, setAttachments] = useState<LocalAttachment[]>([]);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [altEditing, setAltEditing] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [restored, setRestored] = useState(false);
  const [showNotice, setShowNotice] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<string | null>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const attachmentsRef = useRef<LocalAttachment[]>([]);
  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);

  const address = wallet.address;
  const profileState = identity.profileState;
  const busy = publisher.busy;
  const showProgress = publisher.stage !== null && publisher.stage !== "published";

  // Load this wallet's draft whenever the account changes; never carry
  // another wallet's text or images over.
  useEffect(() => {
    attachmentsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    const draft = address ? loadDraft(DRAFT_CHAIN, address) : null;
    /* eslint-disable react-hooks/set-state-in-effect -- sync local editor state to the connected wallet */
    setAttachments([]);
    setText(draft?.text ?? "");
    setRestored(Boolean(draft));
    setFileErrors([]);
    setAltEditing(null);
    setShowNotice(address ? !hasSeenPublishNotice(address) : false);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [address]);

  // Autosave text (debounced) for the connected wallet.
  useEffect(() => {
    if (!address) return;
    const timer = setTimeout(() => saveDraft(DRAFT_CHAIN, address, text), 400);
    return () => clearTimeout(timer);
  }, [text, address]);

  // Release previews on unmount.
  useEffect(() => () => attachmentsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl)), []);

  const meaningful = normalizePostText(text).length > 0 || attachments.length > 0;

  // Warn before leaving the page with unsaved images or a publication in progress.
  useEffect(() => {
    if (!isComposerOpen || (!busy && attachments.length === 0)) return;
    const handler = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isComposerOpen, busy, attachments.length]);

  // Grow the textarea with its content.
  useEffect(() => {
    const el = textarea.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 420)}px`;
  }, [text, isComposerOpen]);

  function resetEditor() {
    attachments.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    setAttachments([]);
    setText("");
    setFileErrors([]);
    setAltEditing(null);
    setRestored(false);
    setConfirmDiscard(false);
    publisher.reset();
    publisher.clearPrepared();
  }

  function close() {
    setConfirmDiscard(false);
    setComposerOpen(false);
  }

  function requestClose() {
    if (busy) return; // keep tracking the publication
    if (publisher.stage && publisher.error) publisher.reset();
    // Text is kept as a draft; only unsaved images need a confirmation.
    if (attachments.length > 0) {
      setConfirmDiscard(true);
      return;
    }
    close();
  }

  function discardDraft() {
    if (address) clearDraft(DRAFT_CHAIN, address);
    resetEditor();
  }

  async function addFiles(files: FileList | File[], replaceId: string | null) {
    const list = Array.from(files);
    if (list.length === 0) return;
    setFileErrors([]);
    const errors: string[] = [];
    const slots = replaceId ? 1 : POST_LIMITS.maxImages - attachments.length;
    if (slots <= 0) {
      setFileErrors([`You can add up to ${POST_LIMITS.maxImages} images.`]);
      return;
    }
    if (list.length > slots) errors.push(`Only ${POST_LIMITS.maxImages} images per post. Extra images were skipped.`);
    setPreparing(true);
    const prepared: LocalAttachment[] = [];
    for (const file of list.slice(0, slots)) {
      const result = await preparePostImage(file);
      if (!result.ok) {
        errors.push(`"${file.name}" ${PREPARE_IMAGE_MESSAGE[result.error]}`);
        continue;
      }
      prepared.push({
        id: crypto.randomUUID(),
        name: file.name,
        blob: result.blob,
        previewUrl: URL.createObjectURL(result.blob),
        width: result.width,
        height: result.height,
        mimeType: result.mimeType,
        alt: "",
      });
    }
    setPreparing(false);
    setFileErrors(errors);
    if (prepared.length === 0) return;
    setAttachments((current) => {
      if (replaceId) {
        const old = current.find((item) => item.id === replaceId);
        if (old) URL.revokeObjectURL(old.previewUrl);
        return current.map((item) => (item.id === replaceId ? { ...prepared[0], alt: old?.alt ?? "" } : item));
      }
      return [...current, ...prepared].slice(0, POST_LIMITS.maxImages);
    });
  }

  function onFileInput(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    const target = replaceTarget.current;
    replaceTarget.current = null;
    if (files) void addFiles(files, target);
    event.target.value = "";
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (busy) return;
    if (event.dataTransfer.files?.length) void addFiles(event.dataTransfer.files, null);
  }

  function removeAttachment(id: string) {
    setAttachments((current) => {
      const removed = current.find((item) => item.id === id);
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      return current.filter((item) => item.id !== id);
    });
    if (altEditing === id) setAltEditing(null);
  }

  function moveAttachment(id: string, delta: -1 | 1) {
    setAttachments((current) => {
      const index = current.findIndex((item) => item.id === id);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function publish() {
    setShowNotice(false);
    const result = await publisher.publish({
      text,
      attachments: attachments.map(({ id, blob, width, height, mimeType, alt }) => ({ id, blob, width, height, mimeType, alt })),
    });
    if (result) {
      if (address) clearDraft(DRAFT_CHAIN, address);
      attachments.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      setAttachments([]);
      setText("");
      setRestored(false);
      publisher.reset();
      ui.setLastPublished({ postId: result.postId, hash: result.hash });
      close();
    }
  }

  // ------------------------------------------------------------------ gating
  const length = textLength(normalizePostText(text));
  const overLimit = length > POST_LIMITS.maxTextLength;
  const inputError = meaningful ? validateComposerInput(text, attachments.length, attachments.map((item) => item.alt)) : null;
  const wrongNetwork = wallet.isConnected && !wallet.isSupportedNetwork;
  const noGas = wallet.balance.isZero;
  const storageBlocked = !storage.isLoading && !storage.postsEnabled;
  const canPublish = meaningful && !inputError && !wrongNetwork && !noGas && !storageBlocked && !busy && !preparing;

  let gate: { title: string; body: string; action?: ReactNode } | null = null;
  if (!wallet.isConnected) {
    gate = {
      title: "Connect your wallet to post",
      body: "Your wallet is your identity on ORBYT. You can read posts without one.",
      action: (
        <Button variant="primary" size="lg" className="w-full" onClick={() => { close(); ui.openConnectModal(); }}>
          <Wallet className="h-4 w-4" aria-hidden="true" />
          Connect wallet
        </Button>
      ),
    };
  } else if (profileState.status === "loading") {
    gate = { title: "Loading your profile…", body: "Checking your profile on Avalanche Fuji." };
  } else if (profileState.status === "registry_unavailable") {
    gate = { title: "Posting isn't available yet", body: REGISTRY_STATUS_MESSAGE[profileState.reason as keyof typeof REGISTRY_STATUS_MESSAGE] ?? "Please try again later." };
  } else if (profileState.status === "error") {
    gate = {
      title: "Couldn't load your profile",
      body: "We couldn't reach Avalanche Fuji. Please try again.",
      action: <Button variant="secondary" size="lg" className="w-full" onClick={profileState.retry}>Try again</Button>,
    };
  } else if (profileState.status === "unregistered" || profileState.status === "unsupported_network") {
    gate = {
      title: "Create your profile to post",
      body: "Posts are published under your username. Claim one first. It only takes a minute.",
      action: (
        <Button variant="primary" size="lg" className="w-full" onClick={() => { close(); ui.setOnboardingOpen(true); }}>
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Create profile
        </Button>
      ),
    };
  } else if (postRegistry.status === "loading") {
    gate = { title: "Getting ready…", body: "Connecting to Avalanche Fuji." };
  } else if (postRegistry.status !== "ready") {
    gate = { title: "Posting isn't available yet", body: POST_REGISTRY_STATUS_MESSAGE[postRegistry.status] };
  }

  const editingItem = attachments.find((item) => item.id === altEditing) ?? null;

  return (
    <Dialog open={isComposerOpen} onOpenChange={(open) => (open ? setComposerOpen(true) : requestClose())}>
      <DialogContent
        className={cn(
          "flex max-w-[600px] flex-col p-0",
          "max-sm:inset-0 max-sm:left-0 max-sm:top-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0"
        )}
        onInteractOutside={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        {gate ? (
          <div className="px-6 pb-6 pt-7 text-center">
            <span className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-primary-muted text-primary-soft">
              {gate.title.startsWith("Loading") || gate.title.startsWith("Getting") ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              ) : (
                <PenSquare className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
            <DialogTitle>{gate.title}</DialogTitle>
            <DialogDescription className="mt-1.5">{gate.body}</DialogDescription>
            {gate.action ? <div className="mt-6">{gate.action}</div> : null}
          </div>
        ) : confirmDiscard ? (
          <div className="px-6 pb-6 pt-7">
            <DialogTitle>Close the composer?</DialogTitle>
            <DialogDescription className="mt-1.5">
              Your text is saved as a draft, but attached images can&apos;t be saved and will be removed.
            </DialogDescription>
            <div className="mt-6 grid grid-cols-2 gap-2">
              <Button variant="secondary" size="lg" onClick={() => setConfirmDiscard(false)}>
                Keep editing
              </Button>
              <Button
                variant="primary"
                size="lg"
                onClick={() => {
                  attachments.forEach((item) => URL.revokeObjectURL(item.previewUrl));
                  setAttachments([]);
                  publisher.clearPrepared();
                  close();
                }}
              >
                Remove images
              </Button>
            </div>
          </div>
        ) : showProgress && publisher.stage ? (
          <div className="px-6 pb-6 pt-7">
            <DialogTitle className="mb-5">{publisher.error ? "Your post wasn't published" : "Publishing your post"}</DialogTitle>
            <DialogDescription className="sr-only">Publishing progress</DialogDescription>
            <PublishingProgress stage={publisher.stage} detail={publisher.detail} error={publisher.error} hasImages={attachments.length > 0} />
            {publisher.error ? (
              <div className="mt-6 space-y-3">
                {publisher.error.code === "insufficient_funds" ? (
                  <a href={ACTIVE_CHAIN.faucetUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm text-primary-soft hover:underline">
                    Get test AVAX from the Fuji faucet
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : null}
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" size="lg" onClick={() => publisher.reset()} disabled={publisher.hasPendingTransaction()}>
                    Back to editing
                  </Button>
                  {publisher.error.code === "wrong_network" ? (
                    <Button variant="primary" size="lg" onClick={ui.switchToFuji} disabled={ui.isSwitching}>
                      Switch to Fuji
                    </Button>
                  ) : publisher.error.code === "no_profile" ? (
                    <Button variant="primary" size="lg" onClick={() => { close(); ui.setOnboardingOpen(true); }}>
                      Create profile
                    </Button>
                  ) : (
                    <Button variant="primary" size="lg" onClick={() => void publish()}>
                      {publisher.error.code === "unconfirmed" ? "Check again" : "Try again"}
                    </Button>
                  )}
                </div>
                <p className="text-xs text-foreground-secondary">Your draft is safe. Anything already uploaded won&apos;t be uploaded again.</p>
              </div>
            ) : null}
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="flex items-center gap-3 border-b border-border-subtle px-5 py-4 pr-14">
              <ProfileAvatar address={address} avatarUri={identity.avatarUri} size={40} />
              <div className="min-w-0 flex-1">
                <DialogTitle className="truncate text-[15px]">{identity.primaryLabel}</DialogTitle>
                <DialogDescription className="truncate text-xs">{identity.displayName && identity.username ? `@${identity.username}` : "Create a post"}</DialogDescription>
              </div>
              <div className="flex shrink-0 rounded-full bg-surface p-0.5" role="group" aria-label="What to create">
                <span className="rounded-full bg-primary px-3 py-1 font-display text-xs font-semibold text-primary-foreground">Post</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    close();
                    ui.setBountyComposerOpen(true);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 font-display text-xs font-medium text-foreground-secondary hover:text-foreground disabled:opacity-40"
                >
                  <Trophy className="h-3 w-3" aria-hidden="true" />
                  Bounty
                </button>
              </div>
            </div>

            {/* Body */}
            <div
              className={cn("min-h-0 flex-1 overflow-y-auto px-5 py-4 transition-colors", dragging && "bg-primary-muted/30")}
              onDragOver={(event) => {
                event.preventDefault();
                if (!busy) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
            >
              {restored && text ? (
                <p className="mb-3 flex items-center justify-between gap-2 rounded-[var(--radius-control)] bg-surface px-3 py-2 text-xs text-foreground-secondary">
                  <span>Draft restored. Images aren&apos;t kept in drafts.</span>
                  <button type="button" onClick={discardDraft} className="cursor-pointer font-display font-semibold text-foreground hover:underline">
                    Discard draft
                  </button>
                </p>
              ) : null}

              <label htmlFor="post-composer-text" className="sr-only">
                Post text
              </label>
              <textarea
                id="post-composer-text"
                ref={textarea}
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="What's happening in your orbit?"
                rows={4}
                autoFocus
                disabled={busy}
                className="block min-h-[120px] w-full resize-none bg-transparent text-[17px] leading-[1.55] text-foreground placeholder:text-muted focus:outline-none"
              />

              {attachments.length > 0 ? (
                <div className="mt-3">
                  <MediaPreviewGrid
                    items={attachments}
                    disabled={busy}
                    onRemove={removeAttachment}
                    onMove={moveAttachment}
                    onReplace={(id) => {
                      replaceTarget.current = id;
                      fileInput.current?.click();
                    }}
                    onEditAlt={(id) => setAltEditing((current) => (current === id ? null : id))}
                  />
                </div>
              ) : null}

              {editingItem ? (
                <div className="mt-3 rounded-[var(--radius-card)] bg-surface p-3">
                  <label htmlFor="post-alt-text" className="font-display text-xs font-semibold text-foreground">
                    Image description (alt text) for image {attachments.indexOf(editingItem) + 1}
                  </label>
                  <textarea
                    id="post-alt-text"
                    value={editingItem.alt}
                    maxLength={POST_LIMITS.maxAltLength}
                    onChange={(event) =>
                      setAttachments((current) => current.map((item) => (item.id === editingItem.id ? { ...item, alt: event.target.value } : item)))
                    }
                    rows={2}
                    placeholder="Describe this image for people who can't see it."
                    className="mt-2 block w-full resize-none rounded-[var(--radius-control)] border border-border bg-sidebar px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-primary/60 focus:outline-none"
                  />
                  <div className="mt-2 flex items-center justify-between text-[11px] text-foreground-secondary">
                    <span className="tabular-nums">
                      {textLength(editingItem.alt)} / {POST_LIMITS.maxAltLength}
                    </span>
                    <button type="button" onClick={() => setAltEditing(null)} className="cursor-pointer font-display font-semibold text-foreground hover:underline">
                      Done
                    </button>
                  </div>
                </div>
              ) : null}

              {fileErrors.length > 0 ? (
                <ul role="alert" className="mt-3 space-y-1 rounded-[var(--radius-control)] bg-destructive-muted px-3 py-2 text-xs text-destructive">
                  {fileErrors.map((message) => (
                    <li key={message} className="flex gap-1.5">
                      <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                      {message}
                    </li>
                  ))}
                </ul>
              ) : null}

              {showNotice ? (
                <div className="mt-4 flex gap-2.5 rounded-[var(--radius-card)] bg-surface px-3.5 py-3 text-xs leading-relaxed text-foreground-secondary">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary-soft" aria-hidden="true" />
                  <p>
                    <span className="font-semibold text-foreground">Posts are public.</span> Text and images are published to IPFS and your post is
                    registered on Avalanche. Public records can&apos;t simply be erased, and hiding a post may not remove copies. Don&apos;t share
                    sensitive personal information.
                  </p>
                </div>
              ) : null}

              {wrongNetwork ? (
                <Notice>Switch your wallet to Avalanche Fuji to publish.</Notice>
              ) : noGas ? (
                <Notice>
                  Publishing needs a little test AVAX for the network fee.{" "}
                  <a href={ACTIVE_CHAIN.faucetUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary-soft hover:underline">
                    Get some from the Fuji faucet
                  </a>
                  .
                </Notice>
              ) : storageBlocked ? (
                <Notice>Publishing isn&apos;t available on this deployment yet. Your draft is saved.</Notice>
              ) : null}
            </div>

            {/* Footer */}
            <div className="flex items-center gap-3 border-t border-border-subtle px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <input ref={fileInput} type="file" accept={SUPPORTED_IMAGE_TYPES.join(",")} multiple className="hidden" onChange={onFileInput} />
              <button
                type="button"
                onClick={() => {
                  replaceTarget.current = null;
                  fileInput.current?.click();
                }}
                disabled={busy || preparing || attachments.length >= POST_LIMITS.maxImages}
                className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-3 font-display text-[13px] font-medium text-primary-soft transition-colors hover:bg-primary-muted disabled:pointer-events-none disabled:opacity-40"
                aria-label="Add images"
              >
                {preparing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-4 w-4" aria-hidden="true" />}
                <span className="tabular-nums">
                  {attachments.length}/{POST_LIMITS.maxImages}
                </span>
              </button>

              <span
                className={cn(
                  "ml-auto font-display text-xs tabular-nums",
                  overLimit ? "font-semibold text-destructive" : length > POST_LIMITS.maxTextLength - 200 ? "text-warning" : "text-muted"
                )}
                aria-live="polite"
              >
                {length.toLocaleString()} / {POST_LIMITS.maxTextLength.toLocaleString()}
              </span>

              {wrongNetwork ? (
                <Button variant="primary" size="md" pill onClick={ui.switchToFuji} disabled={ui.isSwitching}>
                  {ui.isSwitching ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                  Switch to Fuji
                </Button>
              ) : (
                <Button variant="primary" size="md" pill onClick={() => void publish()} disabled={!canPublish} title={inputError ?? undefined}>
                  Publish
                </Button>
              )}
            </div>
            {inputError && meaningful ? <p className="-mt-1 px-5 pb-3 text-right text-xs text-destructive">{inputError}</p> : null}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="mt-4 flex gap-2 rounded-[var(--radius-card)] bg-warning-muted px-3.5 py-2.5 text-xs leading-relaxed text-foreground-secondary">
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/** Success toast after a confirmed publication (global, bottom of the screen). */
export function PostPublishedToast() {
  const { lastPublished, setLastPublished } = useWalletUi();
  useEffect(() => {
    if (!lastPublished) return;
    const timer = setTimeout(() => setLastPublished(null), 8000);
    return () => clearTimeout(timer);
  }, [lastPublished, setLastPublished]);
  if (!lastPublished) return null;

  return (
    <div className="fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 md:bottom-6" role="status">
      <div className="orbyt-pop flex items-center gap-3 rounded-full border border-border bg-sidebar py-2 pl-4 pr-2 shadow-[var(--shadow-popover)]" data-state="open">
        <span className="font-display text-sm font-semibold text-foreground">Post published</span>
        <Link
          href={getPostPath(lastPublished.postId)}
          onClick={() => setLastPublished(null)}
          className="rounded-full bg-primary px-3 py-1.5 font-display text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
        >
          View post
        </Link>
        <a
          href={getExplorerTxUrl(lastPublished.hash)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
        >
          Explorer
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
