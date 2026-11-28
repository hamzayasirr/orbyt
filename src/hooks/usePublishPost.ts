"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useConfig, useConnection, usePublicClient, useWriteContract } from "wagmi";
import { getConnection } from "wagmi/actions";
import { POST_REGISTRY } from "@/config/posts";
import { SignInError, useAuthSession } from "@/hooks/useAuthSession";
import { authorPostsQueryKey, postMetadataQueryKey } from "@/hooks/usePosts";
import { toOnChainPost } from "@/lib/posts/chain";
import { markPublishNoticeSeen, rememberPostTx } from "@/lib/posts/drafts";
import { parsePostMetadata } from "@/lib/posts/postMetadata";
import {
  createPublishCache,
  PostPublishError,
  publishPost,
  type ComposerAttachment,
  type PublishErrorCode,
  type PublishInput,
  type PublishResult,
  type PublishStage,
  type StageDetail,
  type UploadedImage,
} from "@/lib/posts/publishWorkflow";
import { fetchIpfsJson } from "@/lib/storage/gateway";
import type { PostImageMimeType } from "@/types/post";

// One publication at a time per browser tab, whatever opened the composer.
let publishInFlight = false;

function httpError(status: number, message: string | undefined, fallback: string): PostPublishError {
  if (status === 401) return new PostPublishError("auth_failed", "Your sign-in expired. Publish again to sign in.");
  if (status === 403) return new PostPublishError("no_profile", message ?? "Create your profile before publishing.");
  if (status === 413 || status === 422) return new PostPublishError("invalid", message ?? fallback);
  if (status === 429) return new PostPublishError("upload_failed", "You've uploaded a lot recently. Please wait a while and try again.");
  if (status === 503) return new PostPublishError("unavailable", message ?? "Publishing isn't available right now.");
  return new PostPublishError("upload_failed", message ?? fallback);
}

function uploadPostImage(attachment: ComposerAttachment, onProgress: (fraction: number) => void): Promise<UploadedImage> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("category", "post");
    form.append("file", attachment.blob, "post-image");
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/storage/images");
    xhr.withCredentials = true;
    xhr.timeout = 90_000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      let data: { uri?: string; width?: number; height?: number; mimeType?: string; message?: string } = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* ignore */
      }
      if (xhr.status >= 200 && xhr.status < 300 && data.uri && data.width && data.height) {
        resolve({ uri: data.uri, width: data.width, height: data.height, mimeType: (data.mimeType ?? "image/webp") as PostImageMimeType });
      } else {
        reject(httpError(xhr.status, data.message, "An image couldn't be uploaded. Please try again."));
      }
    };
    xhr.onerror = () => reject(new PostPublishError("upload_failed", "Network error while uploading an image."));
    xhr.ontimeout = () => reject(new PostPublishError("upload_failed", "An image upload timed out. Please try again."));
    xhr.send(form);
  });
}

async function uploadPostMetadata(json: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch("/api/storage/post-metadata", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: json,
    });
  } catch {
    throw new PostPublishError("upload_failed", "Network error while publishing your post.");
  }
  const data = (await response.json().catch(() => ({}))) as { uri?: string; message?: string };
  if (!response.ok || !data.uri) throw httpError(response.status, data.message, "Publishing your post failed. Please try again.");
  return data.uri;
}

export interface PublishState {
  stage: PublishStage | null;
  detail: StageDetail;
  error: { code: PublishErrorCode; message: string } | null;
  result: PublishResult | null;
}

const IDLE: PublishState = { stage: null, detail: {}, error: null, result: null };

/**
 * React wiring for the post publishing workflow (`lib/posts/publishWorkflow`).
 * Uploaded media, the metadata URI and any submitted transaction hash are
 * kept between attempts so retries never re-upload or re-submit.
 */
export function usePublishPost() {
  const config = useConfig();
  const { address, chainId } = useConnection();
  const publicClient = usePublicClient({ chainId: POST_REGISTRY.chainId });
  const queryClient = useQueryClient();
  const write = useWriteContract();
  const auth = useAuthSession();
  const cache = useRef(createPublishCache());
  const [state, setState] = useState<PublishState>(IDLE);
  const [busy, setBusy] = useState(false);

  // A different account or network invalidates prepared uploads and tracking.
  useEffect(() => {
    cache.current = createPublishCache();
  }, [address, chainId]);

  const publish = useCallback(
    async (input: PublishInput): Promise<PublishResult | null> => {
      if (publishInFlight) return null; // double clicks / second composer
      if (!address || !publicClient || !POST_REGISTRY.address) {
        setState({ ...IDLE, error: { code: "not_connected", message: "Connect your wallet to publish." } });
        return null;
      }
      publishInFlight = true;
      setBusy(true);
      setState({ ...IDLE, stage: "preparing" });
      const registry = POST_REGISTRY.address;
      const account = address;

      try {
        const result = await publishPost(
          input,
          {
            account,
            chainId: chainId ?? 0,
            expectedChainId: POST_REGISTRY.chainId,
            registry,
            getCurrent: () => {
              const live = getConnection(config);
              return { account: live.address, chainId: live.chainId };
            },
            hasSession: () => auth.hasFreshSession(),
            signIn: async () => {
              try {
                await auth.signIn();
              } catch (error) {
                if (error instanceof SignInError) {
                  throw new PostPublishError(
                    error.code === "rejected" ? "auth_rejected" : error.code === "unavailable" ? "unavailable" : "auth_failed",
                    error.code === "rejected" ? "You declined the sign-in request. Nothing was published." : error.message
                  );
                }
                throw error;
              }
            },
            uploadImage: uploadPostImage,
            uploadMetadata: uploadPostMetadata,
            fetchMetadata: (uri) => fetchIpfsJson(uri, { timeoutMs: 8000, maxBytes: 32 * 1024, rounds: 1 }),
            simulate: async (uri) => {
              await publicClient.simulateContract({
                account,
                address: registry,
                abi: POST_REGISTRY.abi,
                functionName: "createPost",
                args: [uri],
              });
            },
            estimate: async (uri) => {
              const [gas, fees] = await Promise.all([
                publicClient.estimateContractGas({
                  account,
                  address: registry,
                  abi: POST_REGISTRY.abi,
                  functionName: "createPost",
                  args: [uri],
                }),
                publicClient.estimateFeesPerGas(),
              ]);
              const padded = (gas * BigInt(120)) / BigInt(100);
              const perGas = fees.maxFeePerGas ?? fees.gasPrice ?? BigInt(0);
              return { gas: padded, fee: padded * perGas };
            },
            getBalance: () => publicClient.getBalance({ address: account }),
            submit: (uri, gas) =>
              write.mutateAsync({
                address: registry,
                abi: POST_REGISTRY.abi,
                functionName: "createPost",
                args: [uri],
                chainId: POST_REGISTRY.chainId,
                gas,
              }),
            waitForReceipt: (hash) => publicClient.waitForTransactionReceipt({ hash, timeout: 90_000 }),
            readPost: async (postId, blockNumber) =>
              toOnChainPost(
                await publicClient.readContract({
                  address: registry,
                  abi: POST_REGISTRY.abi,
                  functionName: "getPost",
                  args: [postId],
                  blockNumber,
                })
              ),
            onStage: (stage, detail) => setState((prev) => ({ ...prev, stage, detail: detail ?? {}, error: null })),
          },
          cache.current
        );

        // Seed caches with what we just verified, then refresh lists/counts.
        rememberPostTx(registry, result.postId, result.hash);
        markPublishNoticeSeen(account);
        if (result.metadataJson) {
          const parsed = parsePostMetadata(JSON.parse(result.metadataJson));
          if (parsed.status === "ok") {
            queryClient.setQueryData(postMetadataQueryKey(result.uri), { kind: "ok", metadata: parsed.metadata });
          }
        }
        void queryClient.invalidateQueries({ queryKey: authorPostsQueryKey(account) });
        void queryClient.resetQueries({ queryKey: ["global-feed"] });
        void queryClient.invalidateQueries({ queryKey: ["readContracts"] });
        void queryClient.invalidateQueries({ queryKey: ["readContract"] });
        setState({ stage: "published", detail: { hash: result.hash }, error: null, result });
        return result;
      } catch (error) {
        const known =
          error instanceof PostPublishError
            ? error
            : new PostPublishError("unknown", "Something went wrong. Your draft is still here.");
        setState((prev) => ({ ...prev, error: { code: known.code, message: known.message } }));
        return null;
      } finally {
        publishInFlight = false;
        setBusy(false);
      }
    },
    [address, chainId, publicClient, config, auth, write, queryClient]
  );

  const reset = useCallback(() => setState(IDLE), []);
  /** Forget prepared uploads (e.g. when the draft is discarded). */
  const clearPrepared = useCallback(() => {
    if (!cache.current.pending) cache.current = createPublishCache();
  }, []);

  return {
    ...state,
    busy,
    publish,
    reset,
    clearPrepared,
    /** A transaction was submitted but not confirmed yet (retry resumes tracking). */
    hasPendingTransaction: () => cache.current.pending !== null,
  };
}
