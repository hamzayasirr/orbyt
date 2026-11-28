"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useConnection, usePublicClient, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { SOCIAL_REGISTRY } from "@/config/registry";
import { classifyWalletError } from "@/lib/blockchain/errors";
import { validateUsernameFormat } from "@/lib/identity/username";
import type { OnChainProfile } from "@/types/profile";

export type RegisterPhase =
  | "idle"
  | "preparing"
  | "ready" // simulated + estimated; waiting for the user's explicit confirm
  | "awaiting_approval"
  | "submitted"
  | "confirming"
  | "registered"
  | "rejected"
  | "failed";

function revertMessage(error: unknown): string {
  const text = String((error as { message?: string })?.message ?? "");
  if (/UsernameTaken/.test(text)) return "Someone just took that username. Try another one.";
  if (/AlreadyRegistered/.test(text)) return "This wallet already has a profile.";
  if (/InvalidUsername/.test(text)) return "That username isn't allowed.";
  if (/insufficient funds/i.test(text)) return "Not enough test AVAX to pay the network fee.";
  return "Registration would fail right now. Please try again.";
}

/**
 * SocialRegistry.registerProfile lifecycle. Success is reported only after a
 * successful receipt AND a fresh on-chain read confirms the registered username.
 */
export function useRegisterProfile() {
  const { address: account, chainId } = useConnection();
  const publicClient = usePublicClient({ chainId: SOCIAL_REGISTRY.chainId });
  const queryClient = useQueryClient();
  const write = useWriteContract();
  // `write` is a new object every render; its `reset` is stable. Depending on
  // `write` made `reset` unstable and caused an update loop in effects using it.
  const { reset: resetWrite } = write;

  const [phase, setPhase] = useState<RegisterPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [maxFee, setMaxFee] = useState<bigint | null>(null);
  const [gas, setGas] = useState<bigint | null>(null);
  const [hash, setHash] = useState<`0x${string}` | undefined>(undefined);
  const [profile, setProfile] = useState<OnChainProfile | null>(null);
  const pendingUsername = useRef<string | null>(null);
  const submitting = useRef(false);

  const receipt = useWaitForTransactionReceipt({
    hash,
    chainId: SOCIAL_REGISTRY.chainId,
    query: { enabled: Boolean(hash) },
  });

  useEffect(() => {
    if (!hash || !publicClient || !account || !SOCIAL_REGISTRY.address) return;
    /* eslint-disable react-hooks/set-state-in-effect -- mirror receipt query into the registration state machine */
    if (receipt.isLoading) {
      setPhase("confirming");
      return;
    }
    if (receipt.isError) {
      setPhase("failed");
      setError("Couldn't confirm the transaction. Check it on the explorer.");
      return;
    }
    if (!receipt.data) return;
    if (receipt.data.status !== "success") {
      setPhase("failed");
      setError("The registration was reverted on-chain (the username may have just been taken).");
      return;
    }
    /* eslint-enable react-hooks/set-state-in-effect */

    let cancelled = false;
    void (async () => {
      try {
        const raw = await publicClient.readContract({
          address: SOCIAL_REGISTRY.address!,
          abi: SOCIAL_REGISTRY.abi,
          functionName: "getProfile",
          args: [account],
          blockNumber: receipt.data.blockNumber,
        });
        if (cancelled) return;
        if (raw.exists && raw.username === pendingUsername.current) {
          setProfile({
            owner: account,
            username: raw.username,
            metadataURI: raw.metadataURI,
            registeredAt: Number(raw.registeredAt),
          });
          setPhase("registered");
          await queryClient.invalidateQueries();
        } else {
          setPhase("failed");
          setError("The transaction succeeded but the profile couldn't be confirmed. Refresh to check.");
        }
      } catch {
        if (!cancelled) {
          setPhase("failed");
          setError("Couldn't read your new profile from Avalanche Fuji. Refresh to check.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hash, receipt.isLoading, receipt.isError, receipt.data, publicClient, account, queryClient]);

  /** Pre-checks, simulation and fee estimate. Does not ask the wallet for anything. */
  const prepare = useCallback(
    async (username: string, avaxBalance: bigint | undefined) => {
      setError(null);
      if (!publicClient || !account || !SOCIAL_REGISTRY.address) {
        setError("Connect your wallet first.");
        return false;
      }
      if (chainId !== SOCIAL_REGISTRY.chainId) {
        setError("Switch your wallet to Avalanche Fuji first.");
        return false;
      }
      if (validateUsernameFormat(username)) {
        setError("That username isn't valid.");
        return false;
      }
      setPhase("preparing");
      try {
        const [has, available] = await Promise.all([
          publicClient.readContract({
            address: SOCIAL_REGISTRY.address,
            abi: SOCIAL_REGISTRY.abi,
            functionName: "hasProfile",
            args: [account],
          }),
          publicClient.readContract({
            address: SOCIAL_REGISTRY.address,
            abi: SOCIAL_REGISTRY.abi,
            functionName: "isUsernameAvailable",
            args: [username],
          }),
        ]);
        if (has) throw new Error("AlreadyRegistered");
        if (!available) throw new Error("UsernameTaken");

        const request = {
          account,
          address: SOCIAL_REGISTRY.address,
          abi: SOCIAL_REGISTRY.abi,
          functionName: "registerProfile",
          args: [username, ""],
        } as const;
        await publicClient.simulateContract(request);
        const [estimatedGas, fees] = await Promise.all([
          publicClient.estimateContractGas(request),
          publicClient.estimateFeesPerGas(),
        ]);
        const perGas = fees.maxFeePerGas ?? fees.gasPrice ?? BigInt(0);
        const fee = estimatedGas * perGas;
        setGas(estimatedGas);
        setMaxFee(fee);
        if (avaxBalance !== undefined && fee > avaxBalance) {
          setPhase("idle");
          setError("Not enough test AVAX to pay the network fee. Get some from the Fuji faucet.");
          return false;
        }
        setPhase("ready");
        return true;
      } catch (err) {
        setPhase("idle");
        setError(revertMessage(err));
        return false;
      }
    },
    [publicClient, account, chainId]
  );

  /** Explicit user action: asks the wallet to sign registerProfile. */
  const register = useCallback(
    async (username: string) => {
      if (submitting.current || !SOCIAL_REGISTRY.address) return;
      if (chainId !== SOCIAL_REGISTRY.chainId) {
        setError("Switch your wallet to Avalanche Fuji first.");
        return;
      }
      submitting.current = true;
      pendingUsername.current = username;
      setError(null);
      setPhase("awaiting_approval");
      try {
        const txHash = await write.mutateAsync({
          address: SOCIAL_REGISTRY.address,
          abi: SOCIAL_REGISTRY.abi,
          functionName: "registerProfile",
          args: [username, ""],
          chainId: SOCIAL_REGISTRY.chainId,
          ...(gas ? { gas: (gas * BigInt(120)) / BigInt(100) } : {}),
        });
        setHash(txHash);
        setPhase("submitted");
      } catch (err) {
        if (classifyWalletError(err) === "rejected") {
          setPhase("rejected");
          setError("You rejected the request in your wallet. Nothing was registered.");
        } else {
          setPhase("failed");
          setError(revertMessage(err));
        }
      } finally {
        submitting.current = false;
      }
    },
    [chainId, gas, write]
  );

  const reset = useCallback(() => {
    setPhase("idle");
    setError(null);
    setMaxFee(null);
    setGas(null);
    setHash(undefined);
    setProfile(null);
    pendingUsername.current = null;
    resetWrite();
  }, [resetWrite]);

  return { phase, error, maxFee, hash, profile, prepare, register, reset };
}
