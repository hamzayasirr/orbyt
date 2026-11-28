import type { Metadata } from "next";
import { PageWorkspace } from "@/components/layout/PageWorkspace";
import { WalletDashboard } from "@/components/wallet/WalletDashboard";

export const metadata: Metadata = {
  title: "Wallet",
};

export default function WalletPage() {
  return (
    <PageWorkspace
      title="Wallet"
      description="Your Avalanche Fuji balance and wallet details."
      layoutMode="workspace"
    >
      <WalletDashboard />
    </PageWorkspace>
  );
}
