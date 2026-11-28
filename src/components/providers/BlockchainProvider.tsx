"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider } from "wagmi";
import { wagmiConfig } from "@/lib/blockchain/wagmi";
import { WalletUiProvider } from "@/components/providers/WalletUiProvider";
import { WalletConnectModal } from "@/components/wallet/WalletConnectModal";
import { ReceiveModal } from "@/components/wallet/ReceiveModal";
import { SendTokenModal } from "@/components/wallet/SendTokenModal";
import { OnboardingDialog } from "@/components/profile/OnboardingDialog";
import { CreateBountyDialog } from "@/components/bounties/CreateBountyDialog";
import { PostComposerDialog, PostPublishedToast } from "@/components/social/PostComposerDialog";
import { AuthSessionSync } from "@/hooks/useAuthSession";

/**
 * Application-level blockchain providers (wagmi + TanStack Query).
 * The QueryClient is created once per browser session via lazy useState.
 * Wallet modals are mounted once here and opened from anywhere via useWalletUi().
 */
export function BlockchainProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            gcTime: 5 * 60_000,
            retry: 2,
            refetchOnWindowFocus: true,
          },
        },
      })
  );

  return (
    <WagmiProvider config={wagmiConfig} reconnectOnMount>
      <QueryClientProvider client={queryClient}>
        <WalletUiProvider>
          {children}
          <WalletConnectModal />
          <ReceiveModal />
          <SendTokenModal />
          <OnboardingDialog />
          <PostComposerDialog />
          <CreateBountyDialog />
          <PostPublishedToast />
          <AuthSessionSync />
        </WalletUiProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
