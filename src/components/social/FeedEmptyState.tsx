"use client";

import { MessageSquareText } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { ConnectWalletAction } from "@/components/wallet/WalletConnectButton";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";

/** Home feed empty state that adapts to whether a wallet is connected. */
export function FeedEmptyState() {
  const { isConnected } = useWalletIdentity();

  return (
    <EmptyState
      icon={MessageSquareText}
      title="The community feed is on its way"
      description={
        isConnected
          ? "Posts from across ORBYT will gather here soon. For now, every post lives on its author's profile, and yours are shown above."
          : "Posts from across ORBYT will gather here soon. For now, every post lives on its author's profile. Connect your wallet to start posting."
      }
      action={isConnected ? undefined : <ConnectWalletAction size="md" pill />}
    />
  );
}
