"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useConnection, usePublicClient, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { ORBYT_TOKEN } from "@/config/token";
import { classifyWalletError } from "@/lib/blockchain/errors";

export type TransferPhase =
  | "idle"
  | "preparing"
  | "ready" // simulated + gas estimated, awaiting user confirm
  | "awaiting_approval"
  | "submitted"
  | "confirming"
  | "confirmed"
  | "rejected"
  | "failed";

export interface TransferEstimate {
  gas: bigint;
  /** Estimated max fee in AVAX wei (gas * maxFeePerGas); upper bound. */
  maxFee: bigint;
}

function simulationMessage(error: unknown): string {
  const text = String((error as { shortMessage?: string })?.shortMessage ?? "");
  if (/InsufficientBalance/i.test(text)) return "Insufficient ORBT balance for this transfer.";
  if (/InvalidReceiver/i.test(text)) return "This recipient can't receive ORBT.";
  if (/insufficient funds/i.test(text)) return "Not enough AVAX to pay the network fee.";
  return "This transfer would fail on-chain. Check the amount and recipient.";
}

/**
 * ORBT transfer lifecycle: simulate + estimate → explicit wallet approval →
 * submitted (real hash) → confirming → confirmed only after a successful
 * receipt. Balances are invalidated after confirmation.
 */
export function useTokenTransfer() {
  const { address: account, chainId } = useConnection();
  const publicClient = usePublicClient({ chainId: ORBYT_TOKEN.chainId });
  const queryClient = useQueryClient();
  const write = useWriteContract();
  // `write` is a new object every render; its `reset` is stable (see useRegisterProfile).
  const { reset: resetWrite } = write;

  const [phase, setPhase] = useState<TransferPhase>("idle");
  const [estimate, setEstimate] = useState<TransferEstimate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hash, setHash] = useState<`0x${string}` | undefined>(undefined);
  const submitting = useRef(false);

  const receipt = useWaitForTransactionReceipt({
    hash,
    chainId: ORBYT_TOKEN.chainId,
    query: { enabled: Boolean(hash) },
  });

  useEffect(() => {
    if (!hash) return;
    /* eslint-disable react-hooks/set-state-in-effect -- mirror receipt query into the transfer state machine */
    if (receipt.isLoading) setPhase("confirming");
    else if (receipt.isError) {
      setPhase("failed");
      setError("Couldn't confirm the transaction. Check it on the explorer.");
    } else if (receipt.data) {
      if (receipt.data.status === "success") {
        setPhase("confirmed");
        void queryClient.invalidateQueries();
      } else {
        setPhase("failed");
        setError("The transaction was reverted on-chain.");
      }
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [hash, receipt.isLoading, receipt.isError, receipt.data, queryClient]);

  const prepare = useCallback(
    async (to: `0x${string}`, amount: bigint) => {
      if (!publicClient || !account || !ORBYT_TOKEN.address) return false;
      if (chainId !== ORBYT_TOKEN.chainId) {
        setError("Switch your wallet to Avalanche Fuji first.");
        return false;
      }
      setPhase("preparing");
      setError(null);
      try {
        const args = [to, amount] as const;
        await publicClient.simulateContract({
          account,
          address: ORBYT_TOKEN.address,
          abi: ORBYT_TOKEN.abi,
          functionName: "transfer",
          args,
        });
        const [gas, fees] = await Promise.all([
          publicClient.estimateContractGas({
            account,
            address: ORBYT_TOKEN.address,
            abi: ORBYT_TOKEN.abi,
            functionName: "transfer",
            args,
          }),
          publicClient.estimateFeesPerGas(),
        ]);
        const perGas = fees.maxFeePerGas ?? fees.gasPrice ?? BigInt(0);
        setEstimate({ gas, maxFee: gas * perGas });
        setPhase("ready");
        return true;
      } catch (err) {
        setPhase("idle");
        setError(simulationMessage(err));
        return false;
      }
    },
    [publicClient, account, chainId]
  );

  const send = useCallback(
    async (to: `0x${string}`, amount: bigint) => {
      if (submitting.current || !ORBYT_TOKEN.address) return; // no duplicate submissions
      if (chainId !== ORBYT_TOKEN.chainId) {
        setError("Switch your wallet to Avalanche Fuji first.");
        return;
      }
      submitting.current = true;
      setError(null);
      setPhase("awaiting_approval");
      try {
        const txHash = await write.mutateAsync({
          address: ORBYT_TOKEN.address,
          abi: ORBYT_TOKEN.abi,
          functionName: "transfer",
          args: [to, amount],
          chainId: ORBYT_TOKEN.chainId,
          ...(estimate ? { gas: (estimate.gas * BigInt(120)) / BigInt(100) } : {}),
        });
        setHash(txHash);
        setPhase("submitted");
      } catch (err) {
        if (classifyWalletError(err) === "rejected") {
          setPhase("rejected");
          setError("You rejected the transaction in your wallet. Nothing was sent.");
        } else {
          setPhase("failed");
          setError("The wallet couldn't submit the transaction. Please try again.");
        }
      } finally {
        submitting.current = false;
      }
    },
    [chainId, estimate, write]
  );

  const reset = useCallback(() => {
    setPhase("idle");
    setEstimate(null);
    setError(null);
    setHash(undefined);
    resetWrite();
  }, [resetWrite]);

  return { phase, estimate, error, hash, prepare, send, reset };
}
