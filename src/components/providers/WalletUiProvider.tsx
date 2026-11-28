"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useConnection, useSwitchChain } from "wagmi";
import { fujiChain } from "@/lib/blockchain/wagmi";
import { getSwitchErrorMessage } from "@/lib/blockchain/errors";

interface WalletUiContextValue {
  isConnectModalOpen: boolean;
  openConnectModal: () => void;
  setConnectModalOpen: (open: boolean) => void;
  isReceiveModalOpen: boolean;
  setReceiveModalOpen: (open: boolean) => void;
  isSendModalOpen: boolean;
  setSendModalOpen: (open: boolean) => void;
  /** Profile onboarding (username registration) dialog. */
  isOnboardingOpen: boolean;
  setOnboardingOpen: (open: boolean) => void;
  /** The single, app-wide post composer (sidebar, home and mobile entry points). */
  isComposerOpen: boolean;
  setComposerOpen: (open: boolean) => void;
  /** The app-wide Create Bounty dialog (marketplace + composer entry points). */
  isBountyComposerOpen: boolean;
  setBountyComposerOpen: (open: boolean) => void;
  /** Most recent confirmed publication in this session (drives the success toast). */
  lastPublished: { postId: bigint; hash: `0x${string}` } | null;
  setLastPublished: (value: { postId: bigint; hash: `0x${string}` } | null) => void;
  /** User-initiated request to switch the wallet to Avalanche Fuji. */
  switchToFuji: () => void;
  isSwitching: boolean;
  switchError: string | null;
}

const WalletUiContext = createContext<WalletUiContextValue | null>(null);

/**
 * Shared wallet UI state: connect/receive modal visibility and a single
 * network-switch mutation so every "Switch to Fuji" control reflects the same
 * pending / failed state and duplicate wallet popups are avoided.
 */
export function WalletUiProvider({ children }: { children: ReactNode }) {
  const [isConnectModalOpen, setConnectModalOpen] = useState(false);
  const [isReceiveModalOpen, setReceiveModalOpen] = useState(false);
  const [isSendModalOpen, setSendModalOpen] = useState(false);
  const [isOnboardingOpen, setOnboardingOpen] = useState(false);
  const [isComposerOpen, setComposerOpen] = useState(false);
  const [isBountyComposerOpen, setBountyComposerOpen] = useState(false);
  const [lastPublished, setLastPublished] = useState<{ postId: bigint; hash: `0x${string}` } | null>(null);
  const { chainId, address } = useConnection();
  const switchChain = useSwitchChain();
  const { mutate, reset, isPending, error } = switchChain;

  // Clear stale switch errors once the network or account actually changes.
  useEffect(() => {
    reset();
  }, [chainId, address, reset]);

  const switchToFuji = useCallback(() => {
    if (isPending) return;
    mutate({ chainId: fujiChain.id });
  }, [isPending, mutate]);

  const openConnectModal = useCallback(() => setConnectModalOpen(true), []);

  const value = useMemo<WalletUiContextValue>(
    () => ({
      isConnectModalOpen,
      openConnectModal,
      setConnectModalOpen,
      isReceiveModalOpen,
      setReceiveModalOpen,
      isSendModalOpen,
      setSendModalOpen,
      isOnboardingOpen,
      setOnboardingOpen,
      isComposerOpen,
      setComposerOpen,
      isBountyComposerOpen,
      setBountyComposerOpen,
      lastPublished,
      setLastPublished,
      switchToFuji,
      isSwitching: isPending,
      switchError: error ? getSwitchErrorMessage(error) : null,
    }),
    [
      isConnectModalOpen,
      openConnectModal,
      isReceiveModalOpen,
      isSendModalOpen,
      isOnboardingOpen,
      isComposerOpen,
      isBountyComposerOpen,
      lastPublished,
      switchToFuji,
      isPending,
      error,
    ]
  );

  return <WalletUiContext.Provider value={value}>{children}</WalletUiContext.Provider>;
}

export function useWalletUi(): WalletUiContextValue {
  const context = useContext(WalletUiContext);
  if (!context) throw new Error("useWalletUi must be used within WalletUiProvider");
  return context;
}
