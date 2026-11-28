"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useConfig, useConnection, usePublicClient, useWriteContract } from "wagmi";
import { getConnection } from "wagmi/actions";
import { BOUNTY_ESCROW } from "@/config/bounties";
import { ORBYT_TOKEN } from "@/config/token";
import { SignInError, useAuthSession } from "@/hooks/useAuthSession";
import { rememberBountyTx, toOnChainBounty, toOnChainSubmission } from "@/lib/bounties/chain";
import {
  BountyFlowError,
  createBountyFlow,
  createBountyFlowCache,
  settleBountyFlow,
  submitSolutionFlow,
  type BountyEnv,
  type BountyErrorCode,
  type BountyStage,
  type CreateBountyInput,
  type EscrowCall,
  type SettleInput,
  type StageInfo,
  type SubmitSolutionInput,
} from "@/lib/bounties/workflows";
import { fetchIpfsJson } from "@/lib/storage/gateway";
import { uploadErrorMessage, UploadHttpError, uploadImageBlob, uploadJsonDocument } from "@/lib/storage/clientUpload";

// One bounty transaction flow at a time per tab.
let flowInFlight = false;

export interface FlowState {
  stage: BountyStage | null;
  info: StageInfo;
  error: { code: BountyErrorCode; message: string } | null;
}

const IDLE: FlowState = { stage: null, info: {}, error: null };

function toFlowError(error: unknown): BountyFlowError {
  if (error instanceof BountyFlowError) return error;
  if (error instanceof UploadHttpError) {
    const mapped = uploadErrorMessage(error);
    const code: BountyErrorCode = mapped.code === "rate_limited" ? "upload_failed" : mapped.code;
    return new BountyFlowError(code, mapped.message);
  }
  return new BountyFlowError("unknown", "Something went wrong. Nothing was lost; please try again.");
}

/** Shared wiring: wallet, session, uploads, escrow calls and receipts. */
function useBountyFlow() {
  const config = useConfig();
  const { address, chainId } = useConnection();
  const client = usePublicClient({ chainId: BOUNTY_ESCROW.chainId });
  const queryClient = useQueryClient();
  const write = useWriteContract();
  const auth = useAuthSession();
  const cache = useRef(createBountyFlowCache());
  const [state, setState] = useState<FlowState>(IDLE);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    cache.current = createBountyFlowCache();
  }, [address, chainId]);

  const buildEnv = useCallback((): BountyEnv | null => {
    if (!address || !client || !BOUNTY_ESCROW.address) return null;
    const escrowAddress = BOUNTY_ESCROW.address;
    const base = { address: escrowAddress, abi: BOUNTY_ESCROW.abi } as const;
    return {
      account: address,
      expectedChainId: BOUNTY_ESCROW.chainId,
      escrow: escrowAddress,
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
            throw new BountyFlowError(
              error.code === "rejected" ? "auth_rejected" : error.code === "unavailable" ? "unavailable" : "auth_failed",
              error.code === "rejected" ? "You declined the sign-in request. Nothing was sent." : error.message
            );
          }
          throw error;
        }
      },
      uploadImage: (attachment, onProgress) => uploadImageBlob(attachment.blob, "bounty", onProgress).catch((e) => Promise.reject(toFlowError(e))),
      uploadMetadata: (json) => uploadJsonDocument("/api/storage/bounty-metadata", json).catch((e) => Promise.reject(toFlowError(e))),
      fetchMetadata: (uri) => fetchIpfsJson(uri, { timeoutMs: 8000, maxBytes: 48 * 1024, rounds: 1 }),
      simulate: async (call: EscrowCall) => {
        await client.simulateContract({ ...base, account: address, ...call } as never);
      },
      estimate: async (call: EscrowCall) => {
        const [gas, fees] = await Promise.all([
          client.estimateContractGas({ ...base, account: address, ...call } as never),
          client.estimateFeesPerGas(),
        ]);
        const padded = (gas * BigInt(125)) / BigInt(100);
        return { gas: padded, fee: padded * (fees.maxFeePerGas ?? fees.gasPrice ?? BigInt(0)) };
      },
      getAvaxBalance: () => client.getBalance({ address }),
      submit: (call: EscrowCall, gas: bigint) => write.mutateAsync({ ...base, ...call, chainId: BOUNTY_ESCROW.chainId, gas } as never),
      waitForReceipt: (hash) => client.waitForTransactionReceipt({ hash, timeout: 90_000 }),
      readBounty: async (bountyId, blockNumber) =>
        toOnChainBounty(await client.readContract({ ...base, functionName: "getBounty", args: [bountyId], ...(blockNumber ? { blockNumber } : {}) })),
      onStage: (stage, info) => setState({ stage, info: info ?? {}, error: null }),
    };
  }, [address, client, config, auth, write]);

  const run = useCallback(
    async <T,>(task: (env: BountyEnv) => Promise<T>): Promise<T | null> => {
      if (flowInFlight) return null;
      const env = buildEnv();
      if (!env) {
        setState({ ...IDLE, error: { code: "not_connected", message: "Connect your wallet to continue." } });
        return null;
      }
      flowInFlight = true;
      setBusy(true);
      setState({ ...IDLE, stage: "preparing" });
      try {
        const result = await task(env);
        await queryClient.invalidateQueries();
        return result;
      } catch (error) {
        const known = toFlowError(error);
        setState((prev) => ({ ...prev, error: { code: known.code, message: known.message } }));
        return null;
      } finally {
        flowInFlight = false;
        setBusy(false);
      }
    },
    [buildEnv, queryClient]
  );

  return {
    ...state,
    busy,
    run,
    cache,
    client,
    address,
    write,
    reset: useCallback(() => setState(IDLE), []),
    hasPending: () => cache.current.pending !== null || cache.current.approval !== null,
    clearPrepared: useCallback(() => {
      if (!cache.current.pending && !cache.current.approval) cache.current = createBountyFlowCache();
    }, []),
  };
}

/** Create a funded bounty: uploads → exact ORBT approval (if needed) → createBounty → verify. */
export function useCreateBounty() {
  const flow = useBountyFlow();
  const { run, client, address, write, cache } = flow;
  const create = useCallback(
    (input: CreateBountyInput) =>
      run(async (env) => {
        if (!ORBYT_TOKEN.address) throw new BountyFlowError("unavailable", "The ORBT token isn't configured.");
        const token = { address: ORBYT_TOKEN.address, abi: ORBYT_TOKEN.abi } as const;
        const result = await createBountyFlow(
          input,
          {
            ...env,
            getOrbtBalance: () => client!.readContract({ ...token, functionName: "balanceOf", args: [address!] }),
            getAllowance: () => client!.readContract({ ...token, functionName: "allowance", args: [address!, BOUNTY_ESCROW.address!] }),
            approve: (amount) =>
              write.mutateAsync({ ...token, functionName: "approve", args: [BOUNTY_ESCROW.address!, amount], chainId: ORBYT_TOKEN.chainId }),
          },
          cache.current
        );
        rememberBountyTx(result.bountyId, "BountyCreated", result.hash);
        return result;
      }),
    [run, client, address, write, cache]
  );
  return { ...flow, create };
}

/** Submit a solution: uploads → submitSolution → verify. */
export function useSubmitSolution() {
  const flow = useBountyFlow();
  const { run, client, cache } = flow;
  const submit = useCallback(
    (input: SubmitSolutionInput) =>
      run((env) =>
        submitSolutionFlow(
          input,
          {
            ...env,
            readSubmission: async (submissionId, blockNumber) =>
              toOnChainSubmission(
                await client!.readContract({
                  address: BOUNTY_ESCROW.address!,
                  abi: BOUNTY_ESCROW.abi,
                  functionName: "getSubmission",
                  args: [submissionId],
                  ...(blockNumber ? { blockNumber } : {}),
                })
              ),
          },
          cache.current
        )
      ),
    [run, client, cache]
  );
  return { ...flow, submit };
}

/** Select a winner (atomic payout) or refund an expired bounty. */
export function useSettleBounty() {
  const flow = useBountyFlow();
  const { run, cache } = flow;
  const settle = useCallback(
    (input: SettleInput) =>
      run(async (env) => {
        const result = await settleBountyFlow(input, env, cache.current);
        rememberBountyTx(input.bountyId, input.action === "select" ? "WinnerSelected" : "BountyRefunded", result.hash);
        return result;
      }),
    [run, cache]
  );
  return { ...flow, settle };
}
