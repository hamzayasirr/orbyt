"use client";

import { useCallback, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createSiweMessage } from "viem/siwe";
import { useConnection, useSignMessage } from "wagmi";
import { ACTIVE_CHAIN } from "@/config/chains";
import { SIWE_STATEMENT } from "@/lib/auth/siwe";

const SESSION_QUERY_KEY = ["auth-session"] as const;

interface SessionResponse {
  configured: boolean;
  session: { address: `0x${string}`; expiresAt: number } | null;
}

export class SignInError extends Error {
  constructor(public readonly code: "rejected" | "unavailable" | "failed", message: string) {
    super(message);
    this.name = "SignInError";
  }
}

async function postJson(url: string, body?: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string } & Record<string, unknown>;
  return { ok: response.ok, status: response.status, data };
}

/**
 * Server-verified wallet session (SIWE). A session only counts for the wallet
 * that is currently connected; switching accounts signs the old one out.
 */
export function useAuthSession() {
  const queryClient = useQueryClient();
  const { address } = useConnection();
  const signMessage = useSignMessage();

  const query = useQuery({
    queryKey: SESSION_QUERY_KEY,
    queryFn: async (): Promise<SessionResponse> => {
      const response = await fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error("session lookup failed");
      const data = (await response.json()) as SessionResponse;
      // Treat an already-expired session as signed out (checked at fetch time, not during render).
      if (data.session && data.session.expiresAt * 1000 <= Date.now()) return { ...data, session: null };
      return data;
    },
    staleTime: 60_000,
  });

  const session = query.data?.session ?? null;
  const isAuthenticated = Boolean(
    session && address && session.address.toLowerCase() === address.toLowerCase()
  );

  /** Re-reads the session from the server (use right before protected calls). */
  const hasFreshSession = useCallback(async () => {
    const result = await query.refetch();
    const fresh = result.data?.session;
    return Boolean(fresh && address && fresh.address.toLowerCase() === address.toLowerCase());
  }, [query, address]);

  const signIn = useCallback(async () => {
    if (!address) throw new SignInError("failed", "Connect your wallet first.");
    const nonceResponse = await postJson("/api/auth/nonce");
    if (!nonceResponse.ok) {
      throw new SignInError(
        nonceResponse.status === 503 ? "unavailable" : "failed",
        nonceResponse.data.message ?? "Sign-in is unavailable right now."
      );
    }
    const now = new Date();
    const message = createSiweMessage({
      domain: window.location.host,
      uri: window.location.origin,
      address,
      chainId: ACTIVE_CHAIN.id,
      nonce: String(nonceResponse.data.nonce),
      version: "1",
      statement: SIWE_STATEMENT,
      issuedAt: now,
      expirationTime: new Date(now.getTime() + 10 * 60 * 1000),
    });

    let signature: `0x${string}`;
    try {
      signature = await signMessage.mutateAsync({ message });
    } catch {
      throw new SignInError("rejected", "You declined the sign-in request in your wallet.");
    }

    const verify = await postJson("/api/auth/verify", { message, signature });
    if (!verify.ok) throw new SignInError("failed", verify.data.message ?? "Sign-in failed. Please try again.");
    await queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
  }, [address, signMessage, queryClient]);

  const signOut = useCallback(async () => {
    await postJson("/api/auth/logout").catch(() => undefined);
    await queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
  }, [queryClient]);

  return {
    configured: query.data?.configured ?? null,
    session,
    isAuthenticated,
    isLoading: query.isLoading,
    hasFreshSession,
    signIn,
    signOut,
  };
}

/**
 * Mounted once: revokes a session that belongs to a different wallet than the
 * connected one (account switch) or when the wallet disconnects.
 */
export function AuthSessionSync() {
  const { address, status } = useConnection();
  const { session, signOut } = useAuthSession();
  const signingOut = useRef(false);

  useEffect(() => {
    if (!session || signingOut.current || status === "reconnecting" || status === "connecting") return;
    const mismatch = !address || session.address.toLowerCase() !== address.toLowerCase();
    if (mismatch) {
      signingOut.current = true;
      void signOut().finally(() => {
        signingOut.current = false;
      });
    }
  }, [session, address, status, signOut]);

  return null;
}
