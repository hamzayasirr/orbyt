"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Info,
  Loader2,
  Lock,
  Trash2,
  XCircle,
} from "lucide-react";
import { getExplorerTxUrl } from "@/config/chains";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { ImageCropper } from "@/components/profile/ImageCropper";
import { IpfsImage } from "@/components/profile/IpfsImage";
import { ProfileCover } from "@/components/profile/ProfileCover";
import { WalletAvatar } from "@/components/wallet/WalletAvatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useProfilePublisher, type ImageDraft, type ProfileDraft, type PublishPhase } from "@/hooks/useProfilePublisher";
import { STORAGE_UNAVAILABLE_MESSAGE, useStorageStatus } from "@/hooks/useStorageStatus";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { shortenAddress } from "@/lib/blockchain/format";
import { BIO_MAX, buildProfileMetadata, DISPLAY_NAME_MAX, WEBSITE_MAX } from "@/lib/identity/profileMetadata";
import { detectImageType, IMAGE_ERROR_MESSAGE, MAX_SELECTED_FILE_BYTES, type UploadCategory } from "@/lib/storage/media";
import { cn } from "@/lib/utils/cn";
import type { OnChainProfile, ProfileMetadata } from "@/types/profile";

interface EditProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: OnChainProfile;
  metadata: ProfileMetadata | null;
}

const IN_FLIGHT: PublishPhase[] = [
  "authenticating",
  "validating",
  "uploading_avatar",
  "uploading_cover",
  "publishing_metadata",
  "verifying_metadata",
  "preparing_tx",
  "awaiting_approval",
  "submitted",
  "confirming",
];

const PHASE_LABEL: Partial<Record<PublishPhase, string>> = {
  authenticating: "Sign in with your wallet (no fee)…",
  validating: "Checking your changes…",
  uploading_avatar: "Uploading profile picture…",
  uploading_cover: "Uploading cover photo…",
  publishing_metadata: "Publishing profile…",
  verifying_metadata: "Making sure it's reachable on IPFS…",
  preparing_tx: "Preparing the update…",
  awaiting_approval: "Confirm the update in your wallet…",
  submitted: "Update submitted…",
  confirming: "Confirming on Avalanche Fuji…",
};

function initialDraft(metadata: ProfileMetadata | null): ProfileDraft {
  return {
    displayName: metadata?.displayName ?? "",
    bio: metadata?.bio ?? "",
    website: metadata?.website ?? "",
    avatar: { kind: "keep" },
    cover: { kind: "keep" },
  };
}

async function validateSelectedFile(file: File): Promise<string | null> {
  if (file.size === 0) return IMAGE_ERROR_MESSAGE.empty;
  if (file.size > MAX_SELECTED_FILE_BYTES) return "That image is larger than 15 MB.";
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (!detectImageType(head)) return IMAGE_ERROR_MESSAGE.unsupported_type;
  return null;
}

export function EditProfileDialog({ open, onOpenChange, profile, metadata }: EditProfileDialogProps) {
  const identity = useWalletIdentity();
  const storage = useStorageStatus();
  const { switchToFuji, isSwitching } = useWalletUi();
  const publisher = useProfilePublisher(profile, metadata);

  const [draft, setDraft] = useState<ProfileDraft>(() => initialDraft(metadata));
  const [crop, setCrop] = useState<{ category: UploadCategory; src: string } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const objectUrls = useRef<string[]>([]);

  const inFlight = IN_FLIGHT.includes(publisher.phase);
  const baseline = useMemo(() => initialDraft(metadata), [metadata]);
  const dirty =
    draft.displayName !== baseline.displayName ||
    draft.bio !== baseline.bio ||
    draft.website !== baseline.website ||
    draft.avatar.kind !== "keep" ||
    draft.cover.kind !== "keep";

  const validation = buildProfileMetadata({
    displayName: draft.displayName,
    bio: draft.bio,
    website: draft.website,
  });
  const fieldErrors = validation.ok ? {} : validation.errors;

  // Warn before leaving the page with unsaved edits or a pending update.
  useEffect(() => {
    if (!open || (!dirty && !inFlight)) return;
    const handler = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [open, dirty, inFlight]);

  useEffect(() => {
    const urls = objectUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function trackUrl(url: string) {
    objectUrls.current.push(url);
    return url;
  }

  function resetAll() {
    setDraft(initialDraft(metadata));
    setCrop(null);
    setFileError(null);
    setConfirmDiscard(false);
    publisher.reset();
    publisher.clearCache();
  }

  function requestClose() {
    if (inFlight) return;
    if (publisher.phase === "updated") {
      onOpenChange(false);
      resetAll();
      return;
    }
    if (dirty) {
      setConfirmDiscard(true);
      return;
    }
    onOpenChange(false);
    resetAll();
  }

  async function pickFile(category: UploadCategory, file: File | undefined) {
    if (!file) return;
    setFileError(null);
    const problem = await validateSelectedFile(file);
    if (problem) {
      setFileError(problem);
      return;
    }
    setCrop({ category, src: trackUrl(URL.createObjectURL(file)) });
  }

  function applyCrop(blob: Blob) {
    if (!crop) return;
    const image: ImageDraft = { kind: "new", id: crypto.randomUUID(), blob, previewUrl: trackUrl(URL.createObjectURL(blob)) };
    setDraft((d) => (crop.category === "avatar" ? { ...d, avatar: image } : { ...d, cover: image }));
    setCrop(null);
  }

  const showStatus = publisher.phase !== "idle" && publisher.phase !== "no_changes";
  const wrongNetwork = identity.isConnected && !identity.isSupportedNetwork;
  const canSave = dirty && validation.ok && storage.enabled && !wrongNetwork && !inFlight;

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : requestClose())}>
      <DialogContent className="max-w-[560px] p-0">
        <div className="px-6 pb-6 pt-6">
          {confirmDiscard ? (
            <div>
              <DialogTitle>Discard your changes?</DialogTitle>
              <DialogDescription className="mt-1.5">Nothing has been published. Your current profile stays as it is.</DialogDescription>
              <div className="mt-6 grid grid-cols-2 gap-2">
                <Button variant="secondary" size="lg" onClick={() => setConfirmDiscard(false)}>
                  Keep editing
                </Button>
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => {
                    onOpenChange(false);
                    resetAll();
                  }}
                >
                  Discard
                </Button>
              </div>
            </div>
          ) : crop ? (
            <div>
              <DialogTitle>{crop.category === "avatar" ? "Adjust profile picture" : "Adjust cover photo"}</DialogTitle>
              <DialogDescription className="mb-4 mt-1">Drag to reposition and use the slider to zoom.</DialogDescription>
              <ImageCropper src={crop.src} category={crop.category} onCancel={() => setCrop(null)} onApply={applyCrop} />
            </div>
          ) : showStatus ? (
            <PublishStatus
              phase={publisher.phase}
              error={publisher.error}
              progress={publisher.progress}
              hash={publisher.hash}
              onRetry={() => void publisher.publish(draft)}
              onBack={() => publisher.reset()}
              onDone={requestClose}
            />
          ) : (
            <>
              <DialogTitle>Edit profile</DialogTitle>
              <DialogDescription className="mt-1">Changes stay private to this window until you save.</DialogDescription>

              {/* Media */}
              <div className="mt-5 overflow-hidden rounded-[var(--radius-panel)] bg-surface">
                <DropZone label="Cover photo" onFile={(file) => void pickFile("cover", file)} className="relative h-32 sm:h-36">
                  <CoverPreview draft={draft.cover} currentUri={metadata?.coverImage} address={profile.owner} />
                  <ImageActions
                    label="cover photo"
                    hasImage={draft.cover.kind === "new" || (draft.cover.kind === "keep" && Boolean(metadata?.coverImage))}
                    onPick={(file) => void pickFile("cover", file)}
                    onRemove={() => setDraft((d) => ({ ...d, cover: { kind: "remove" } }))}
                    className="absolute right-3 top-3"
                  />
                </DropZone>
                <div className="flex items-end justify-between px-4 pb-4">
                  <DropZone label="Profile picture" onFile={(file) => void pickFile("avatar", file)} className="relative z-10 -mt-10 rounded-full">
                    <span className="block rounded-full border-4 border-surface">
                      <AvatarPreview draft={draft.avatar} currentUri={metadata?.avatar} address={profile.owner} />
                    </span>
                  </DropZone>
                  <ImageActions
                    label="profile picture"
                    hasImage={draft.avatar.kind === "new" || (draft.avatar.kind === "keep" && Boolean(metadata?.avatar))}
                    onPick={(file) => void pickFile("avatar", file)}
                    onRemove={() => setDraft((d) => ({ ...d, avatar: { kind: "remove" } }))}
                  />
                </div>
              </div>
              {fileError ? <Note tone="error">{fileError}</Note> : null}
              <p className="mt-2 text-[11px] text-muted">JPEG, PNG or WebP. Location data is removed before publishing.</p>

              {/* Fields */}
              <div className="mt-5 space-y-4">
                <Field label="Display name" count={`${draft.displayName.length}/${DISPLAY_NAME_MAX}`} error={fieldErrors.displayName}>
                  <input
                    value={draft.displayName}
                    maxLength={DISPLAY_NAME_MAX + 10}
                    onChange={(e) => setDraft((d) => ({ ...d, displayName: e.target.value }))}
                    placeholder="Your name"
                    className={inputClass}
                  />
                </Field>

                <div>
                  <span className="font-display text-xs font-medium text-foreground-secondary">Username</span>
                  <div className="mt-1.5 flex items-center justify-between gap-2 rounded-[var(--radius-button)] border border-border-subtle bg-background/60 px-3.5 py-3 text-sm">
                    <span className="truncate text-foreground-secondary">@{profile.username}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Can&apos;t be changed yet
                    </span>
                  </div>
                </div>

                <Field label="Bio" count={`${draft.bio.length}/${BIO_MAX}`} error={fieldErrors.bio}>
                  <textarea
                    value={draft.bio}
                    rows={3}
                    maxLength={BIO_MAX + 20}
                    onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value }))}
                    placeholder="Tell people about yourself"
                    className={cn(inputClass, "resize-none")}
                  />
                </Field>

                <Field label="Website" error={fieldErrors.website}>
                  <input
                    value={draft.website}
                    maxLength={WEBSITE_MAX}
                    inputMode="url"
                    autoComplete="url"
                    onChange={(e) => setDraft((d) => ({ ...d, website: e.target.value }))}
                    placeholder="https://"
                    className={inputClass}
                  />
                </Field>
              </div>

              {!storage.isLoading && !storage.enabled ? <Note tone="warning">{STORAGE_UNAVAILABLE_MESSAGE}</Note> : null}
              {publisher.phase === "no_changes" ? <Note tone="info">Nothing changed, so nothing was published.</Note> : null}

              <p className="mt-5 flex items-start gap-2 text-[11px] leading-relaxed text-muted">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Your profile is public. Saving publishes it to IPFS and updates your profile on Avalanche Fuji for a small
                test-AVAX fee. Earlier versions and images may stay publicly accessible.
              </p>

              <div className="mt-5 grid grid-cols-2 gap-2">
                <Button variant="secondary" size="lg" onClick={requestClose}>
                  Cancel
                </Button>
                {wrongNetwork ? (
                  <Button variant="primary" size="lg" onClick={switchToFuji} disabled={isSwitching}>
                    Switch to Fuji
                  </Button>
                ) : (
                  <Button variant="primary" size="lg" disabled={!canSave} onClick={() => void publisher.publish(draft)}>
                    Save changes
                  </Button>
                )}
              </div>
              <p className="mt-3 text-center font-mono text-[11px] text-muted">{shortenAddress(profile.owner)}</p>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const inputClass =
  "w-full rounded-[var(--radius-button)] border border-border-subtle bg-background px-3.5 py-3 text-sm text-foreground placeholder:text-muted transition-colors focus:border-primary/60 focus:outline-none";

function Field({ label, count, error, children }: { label: string; count?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="flex items-center justify-between font-display text-xs font-medium text-foreground-secondary">
        {label}
        {count ? <span className="tabular-nums text-muted">{count}</span> : null}
      </span>
      <span className="mt-1.5 block">{children}</span>
      {error ? <span className="mt-1.5 block text-xs text-destructive">{error}</span> : null}
    </label>
  );
}

function Note({ tone, children }: { tone: "error" | "warning" | "info"; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "mt-3 flex items-start gap-2 rounded-[var(--radius-button)] px-3 py-2.5 text-xs",
        tone === "error" && "bg-destructive-muted text-destructive",
        tone === "warning" && "bg-warning-muted text-warning",
        tone === "info" && "bg-surface text-foreground-secondary"
      )}
    >
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {children}
    </p>
  );
}

function DropZone({ label, onFile, className, children }: { label: string; onFile: (file: File | undefined) => void; className?: string; children: ReactNode }) {
  const [over, setOver] = useState(false);
  return (
    <div
      aria-label={`${label}: drop an image here`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onFile(e.dataTransfer.files?.[0]);
      }}
      className={cn(className, over && "ring-2 ring-primary")}
    >
      {children}
    </div>
  );
}

function ImageActions({
  label,
  hasImage,
  onPick,
  onRemove,
  className,
}: {
  label: string;
  hasImage: boolean;
  onPick: (file: File | undefined) => void;
  onRemove: () => void;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className={cn("flex gap-1.5", className)}>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label={`Upload ${label}`}
        tabIndex={-1}
        onChange={(e) => {
          onPick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <Button variant="secondary" size="sm" pill onClick={() => inputRef.current?.click()} className="bg-background/80 backdrop-blur">
        {hasImage ? <Camera className="h-3.5 w-3.5" aria-hidden="true" /> : <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />}
        {hasImage ? "Change" : "Upload"}
        <span className="sr-only"> {label}</span>
      </Button>
      {hasImage ? (
        <Button variant="secondary" size="sm" pill onClick={onRemove} aria-label={`Remove ${label}`} className="bg-background/80 backdrop-blur">
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}

function CoverPreview({ draft, currentUri, address }: { draft: ImageDraft; currentUri?: string; address: string }) {
  const fallback = <ProfileCover address={address} />;
  if (draft.kind === "new") {
    // eslint-disable-next-line @next/next/no-img-element -- local preview of the cropped image
    return <img src={draft.previewUrl} alt="New cover preview" className="h-full w-full object-cover" />;
  }
  if (draft.kind === "remove" || !currentUri) return fallback;
  return <IpfsImage uri={currentUri} alt="Current cover" className="h-full w-full" fallback={fallback} />;
}

function AvatarPreview({ draft, currentUri, address }: { draft: ImageDraft; currentUri?: string; address: string }) {
  const fallback = <WalletAvatar address={address} size={80} />;
  const box = "block h-20 w-20 overflow-hidden rounded-full";
  if (draft.kind === "new") {
    // eslint-disable-next-line @next/next/no-img-element -- local preview of the cropped image
    return <img src={draft.previewUrl} alt="New profile picture preview" className={cn(box, "object-cover")} />;
  }
  if (draft.kind === "remove" || !currentUri) return fallback;
  return <IpfsImage uri={currentUri} alt="Current profile picture" className={box} fallback={fallback} />;
}

function PublishStatus({
  phase,
  error,
  progress,
  hash,
  onRetry,
  onBack,
  onDone,
}: {
  phase: PublishPhase;
  error: string | null;
  progress: number | null;
  hash?: `0x${string}`;
  onRetry: () => void;
  onBack: () => void;
  onDone: () => void;
}) {
  const pending = IN_FLIGHT.includes(phase);
  const success = phase === "updated";
  const title = success
    ? "Profile updated"
    : pending
      ? "Saving your profile"
      : phase === "rejected"
        ? "Update cancelled"
        : phase === "upload_failed"
          ? "Upload failed"
          : "Update failed";

  return (
    <div className="flex flex-col items-center py-4 text-center" aria-live="polite">
      {pending ? (
        <Loader2 className="h-12 w-12 animate-spin text-primary" aria-hidden="true" />
      ) : success ? (
        <CheckCircle2 className="h-12 w-12 text-success" aria-hidden="true" />
      ) : (
        <XCircle className="h-12 w-12 text-destructive" aria-hidden="true" />
      )}
      <DialogTitle className="mt-4">{title}</DialogTitle>
      <DialogDescription className="mt-1.5 max-w-sm">
        {success ? "Your changes are live on Avalanche Fuji and IPFS." : error ?? PHASE_LABEL[phase]}
      </DialogDescription>
      {pending && progress !== null ? (
        <div className="mt-4 h-1.5 w-48 overflow-hidden rounded-full bg-surface" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-primary transition-[width] duration-150" style={{ width: `${progress}%` }} />
        </div>
      ) : null}
      {hash ? (
        <a
          href={getExplorerTxUrl(hash)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex max-w-full items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 font-mono text-xs text-foreground-secondary hover:text-foreground"
        >
          <span className="truncate">{shortenAddress(hash, 10, 8)}</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </a>
      ) : null}
      {success ? (
        <Button variant="primary" size="lg" className="mt-6 w-full" onClick={onDone}>
          Done
        </Button>
      ) : !pending ? (
        <div className="mt-6 grid w-full grid-cols-2 gap-2">
          <Button variant="secondary" size="lg" onClick={onBack}>
            Back to editing
          </Button>
          <Button variant="primary" size="lg" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : null}
    </div>
  );
}
