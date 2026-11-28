"use client";

import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useConnection, usePublicClient, useWriteContract } from "wagmi";
import { SOCIAL_REGISTRY } from "@/config/registry";
import { SignInError, useAuthSession } from "@/hooks/useAuthSession";
import { classifyWalletError } from "@/lib/blockchain/errors";
import {
  buildProfileMetadata,
  canonicalMetadataJson,
  parseProfileMetadata,
  type ProfileDraftFields,
} from "@/lib/identity/profileMetadata";
import { fetchIpfsJson } from "@/lib/storage/gateway";
import type { UploadCategory } from "@/lib/storage/media";
import type { OnChainProfile, ProfileMetadata } from "@/types/profile";

export type PublishPhase =
  | "idle"
  | "authenticating"
  | "validating"
  | "uploading_avatar"
  | "uploading_cover"
  | "publishing_metadata"
  | "verifying_metadata"
  | "preparing_tx"
  | "awaiting_approval"
  | "submitted"
  | "confirming"
  | "updated"
  | "no_changes"
  | "upload_failed"
  | "rejected"
  | "failed";

export type ImageDraft =
  | { kind: "keep" }
  | { kind: "remove" }
  | { kind: "new"; id: string; blob: Blob; previewUrl: string };

export interface ProfileDraft {
  displayName: string;
  bio: string;
  website: string;
  avatar: ImageDraft;
  cover: ImageDraft;
}

class PublishError extends Error {
  constructor(public readonly phase: "upload_failed" | "failed" | "rejected", message: string) {
    super(message);
  }
}

function uploadImage(blob: Blob, category: UploadCategory, onProgress: (pct: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("category", category);
    form.append("file", blob, `${category}.webp`);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/storage/images");
    xhr.withCredentials = true;
    xhr.timeout = 60_000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      let data: { uri?: string; message?: string } = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* ignore */
      }
      if (xhr.status >= 200 && xhr.status < 300 && data.uri) resolve(data.uri);
      else reject(new PublishError("upload_failed", data.message ?? "The image upload failed."));
    };
    xhr.onerror = () => reject(new PublishError("upload_failed", "Network error while uploading."));
    xhr.ontimeout = () => reject(new PublishError("upload_failed", "The upload timed out."));
    xhr.send(form);
  });
}

async function publishMetadata(metadata: ProfileMetadata): Promise<string> {
  const response = await fetch("/api/storage/profile-metadata", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: canonicalMetadataJson(metadata),
  });
  const data = (await response.json().catch(() => ({}))) as { uri?: string; message?: string };
  if (!response.ok || !data.uri) throw new PublishError("upload_failed", data.message ?? "Publishing your profile failed.");
  return data.uri;
}

/**
 * Profile publishing workflow. Storage steps and blockchain steps are separate
 * states; uploaded media and metadata are cached so a retry after a rejected
 * or failed transaction never re-uploads identical content. The published
 * profile only changes after the receipt confirms and the registry returns
 * the new URI.
 */
export function useProfilePublisher(profile: OnChainProfile, currentMetadata: ProfileMetadata | null) {
  const { address, chainId } = useConnection();
  const publicClient = usePublicClient({ chainId: SOCIAL_REGISTRY.chainId });
  const queryClient = useQueryClient();
  const write = useWriteContract();
  const auth = useAuthSession();

  const [phase, setPhase] = useState<PublishPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [hash, setHash] = useState<`0x${string}` | undefined>(undefined);
  const uploadedImages = useRef(new Map<string, string>());
  const lastMetadata = useRef<{ json: string; uri: string } | null>(null);
  const running = useRef(false);

  const resolveImage = useCallback(
    async (draft: ImageDraft, current: string | undefined, category: UploadCategory): Promise<string | undefined> => {
      if (draft.kind === "keep") return current;
      if (draft.kind === "remove") return undefined;
      const cached = uploadedImages.current.get(draft.id);
      if (cached) return cached;
      setPhase(category === "avatar" ? "uploading_avatar" : "uploading_cover");
      setProgress(0);
      const uri = await uploadImage(draft.blob, category, setProgress);
      uploadedImages.current.set(draft.id, uri);
      setProgress(null);
      return uri;
    },
    []
  );

  const publish = useCallback(
    async (draft: ProfileDraft) => {
      if (running.current) return; // no duplicate submissions
      running.current = true;
      setError(null);
      setHash(undefined);
      try {
        // 1. Identity checks
        setPhase("validating");
        if (!address || !publicClient || !SOCIAL_REGISTRY.address) throw new PublishError("failed", "Connect your wallet first.");
        if (address.toLowerCase() !== profile.owner.toLowerCase()) throw new PublishError("failed", "Only the profile owner can edit it.");
        if (chainId !== SOCIAL_REGISTRY.chainId) throw new PublishError("failed", "Switch your wallet to Avalanche Fuji first.");

        // 2. Validate text locally before any upload (images are checked server-side too).
        const textOnly: ProfileDraftFields = {
          displayName: draft.displayName,
          bio: draft.bio,
          website: draft.website,
          avatar: currentMetadata?.avatar,
          coverImage: currentMetadata?.coverImage,
        };
        const precheck = buildProfileMetadata(textOnly);
        if (!precheck.ok) throw new PublishError("failed", Object.values(precheck.errors)[0] ?? "Check your profile details.");

        // 3. Server session (one signature, reused while valid).
        if (!(await auth.hasFreshSession())) {
          setPhase("authenticating");
          await auth.signIn();
        }

        // 4. Upload only new images; reuse existing references.
        const avatar = await resolveImage(draft.avatar, currentMetadata?.avatar, "avatar");
        const coverImage = await resolveImage(draft.cover, currentMetadata?.coverImage, "cover");

        // 5. Build canonical metadata.
        setPhase("validating");
        const built = buildProfileMetadata({ ...textOnly, avatar, coverImage });
        if (!built.ok) throw new PublishError("failed", Object.values(built.errors)[0] ?? "Check your profile details.");
        const json = canonicalMetadataJson(built.metadata);
        const currentJson = currentMetadata ? canonicalMetadataJson(currentMetadata) : null;
        const emptyJson = canonicalMetadataJson({ schemaVersion: 1 });
        if (json === currentJson || (!profile.metadataURI && json === emptyJson)) {
          setPhase("no_changes");
          return;
        }

        // 6. Publish metadata (reuse if this exact document was already uploaded).
        let uri = lastMetadata.current?.json === json ? lastMetadata.current.uri : null;
        if (!uri) {
          setPhase("publishing_metadata");
          uri = await publishMetadata(built.metadata);
          lastMetadata.current = { json, uri };
        }

        // 7. Confirm it is retrievable + valid through public gateways (bounded).
        setPhase("verifying_metadata");
        try {
          const fetched = await fetchIpfsJson(uri, { timeoutMs: 8000, rounds: 3 });
          const parsed = parseProfileMetadata(fetched);
          if (parsed.status !== "ok" || canonicalMetadataJson(parsed.metadata) !== json) {
            throw new PublishError("upload_failed", "The published profile didn't match. Please try again.");
          }
        } catch (err) {
          if (err instanceof PublishError) throw err;
          throw new PublishError(
            "upload_failed",
            "Your profile was uploaded but isn't reachable on IPFS yet. Wait a moment and try again — it won't be uploaded twice."
          );
        }

        // 8. Prepare the on-chain update (re-check wallet + network).
        setPhase("preparing_tx");
        const request = {
          account: address,
          address: SOCIAL_REGISTRY.address,
          abi: SOCIAL_REGISTRY.abi,
          functionName: "updateProfileMetadata",
          args: [uri],
        } as const;
        try {
          await publicClient.simulateContract(request);
        } catch (err) {
          const text = String((err as Error)?.message ?? "");
          throw new PublishError(
            "failed",
            /NotRegistered/.test(text)
              ? "This wallet doesn't own a profile."
              : /insufficient funds/i.test(text)
                ? "Not enough test AVAX to pay the network fee."
                : "The profile update would fail right now. Please try again."
          );
        }
        const gas = await publicClient.estimateContractGas(request).catch(() => null);

        // 9. Wallet approval.
        setPhase("awaiting_approval");
        let txHash: `0x${string}`;
        try {
          txHash = await write.mutateAsync({
            address: SOCIAL_REGISTRY.address,
            abi: SOCIAL_REGISTRY.abi,
            functionName: "updateProfileMetadata",
            args: [uri],
            chainId: SOCIAL_REGISTRY.chainId,
            ...(gas ? { gas: (gas * BigInt(120)) / BigInt(100) } : {}),
          });
        } catch (err) {
          if (classifyWalletError(err) === "rejected") {
            throw new PublishError("rejected", "You rejected the update in your wallet. Your published profile hasn't changed.");
          }
          throw new PublishError("failed", "Your wallet couldn't submit the update. Please try again.");
        }
        setHash(txHash);
        setPhase("submitted");

        // 10. Receipt + read-back confirmation.
        setPhase("confirming");
        const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash, timeout: 120_000 });
        if (receipt.status !== "success") throw new PublishError("failed", "The update was reverted on-chain. Your published profile hasn't changed.");
        const onChain = await publicClient.readContract({
          address: SOCIAL_REGISTRY.address,
          abi: SOCIAL_REGISTRY.abi,
          functionName: "getProfile",
          args: [address],
          blockNumber: receipt.blockNumber,
        });
        if (onChain.metadataURI !== uri) throw new PublishError("failed", "The update couldn't be confirmed. Refresh to check.");

        // 11. Refresh everything that reads the profile.
        queryClient.setQueryData(["ipfs-profile-metadata", uri], { kind: "ok", metadata: built.metadata });
        await queryClient.invalidateQueries();
        lastMetadata.current = null;
        uploadedImages.current.clear();
        setPhase("updated");
      } catch (err) {
        setProgress(null);
        if (err instanceof PublishError) {
          setPhase(err.phase);
          setError(err.message);
        } else if (err instanceof SignInError) {
          setPhase(err.code === "rejected" ? "rejected" : "failed");
          setError(err.message);
        } else {
          setPhase("failed");
          setError("Something went wrong. Your published profile hasn't changed.");
        }
      } finally {
        running.current = false;
      }
    },
    [address, chainId, publicClient, profile, currentMetadata, auth, resolveImage, write, queryClient]
  );

  const reset = useCallback(() => {
    setPhase("idle");
    setError(null);
    setProgress(null);
    setHash(undefined);
  }, []);

  /** Clears cached uploads (e.g. when the dialog is discarded). */
  const clearCache = useCallback(() => {
    uploadedImages.current.clear();
    lastMetadata.current = null;
  }, []);

  return { phase, error, progress, hash, publish, reset, clearCache, isAuthenticated: auth.isAuthenticated };
}
