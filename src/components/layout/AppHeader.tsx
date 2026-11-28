"use client";

import type { ReactNode } from "react";
import { BrandMark } from "@/components/layout/BrandMark";
import { NetworkIndicator } from "@/components/wallet/NetworkIndicator";
import { WalletConnectButton } from "@/components/wallet/WalletConnectButton";
import { WrongNetworkBanner } from "@/components/wallet/WrongNetworkBanner";
import { cn } from "@/lib/utils/cn";

interface AppHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}

/**
 * Lens-inspired page heading: bold display title with a quiet subtitle,
 * paired with the live network indicator and wallet control. Sticky with a
 * soft background blur; shows an app-wide wrong-network banner when needed.
 */
export function AppHeader({ title, description, actions, className }: AppHeaderProps) {
  return (
    <header
      className={cn(
        "sticky top-0 z-30 -mx-4 bg-background/85 px-4 pb-4 pt-5 backdrop-blur-md sm:-mx-6 sm:px-6 md:pt-7",
        className
      )}
    >
      {/* Mobile brand row */}
      <div className="mb-4 flex items-center justify-between gap-3 md:hidden">
        <BrandMark />
        <div className="flex items-center gap-2">
          <NetworkIndicator compact />
          <WalletConnectButton />
        </div>
      </div>

      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[26px] font-bold leading-tight tracking-[-0.02em] text-foreground sm:text-[28px]">
            {title}
          </h1>
          {description ? (
            <p className="mt-1 text-sm leading-snug text-foreground-secondary">{description}</p>
          ) : null}
        </div>

        <div className="hidden shrink-0 items-center gap-2 md:flex">
          {actions}
          <NetworkIndicator />
          <WalletConnectButton />
        </div>
      </div>

      <WrongNetworkBanner />
    </header>
  );
}
