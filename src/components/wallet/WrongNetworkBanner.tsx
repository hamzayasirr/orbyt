"use client";

import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { APP_CONFIG } from "@/config/app";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { Button } from "@/components/ui/button";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { fadeInDown } from "@/lib/motion";

/** App-wide notice shown while the wallet is on an unsupported network. */
export function WrongNetworkBanner() {
  const { networkState } = useWalletIdentity();
  const { switchToFuji, isSwitching, switchError, openConnectModal } = useWalletUi();
  const visible =
    networkState === "wrong_network" ||
    networkState === "switch_failed" ||
    networkState === "switching";

  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <motion.div
          variants={fadeInDown}
          initial="hidden"
          animate="visible"
          exit="hidden"
          role="status"
          className="mt-4 flex flex-col gap-3 rounded-[var(--radius-card)] bg-warning-muted px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <div>
              <p className="font-display font-semibold text-foreground">Wrong network</p>
              <p className="text-xs text-foreground-secondary">
                {switchError ??
                  `${APP_CONFIG.name} runs on Avalanche Fuji. Wallet actions are paused until you switch.`}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            {switchError ? (
              <Button variant="ghost" size="sm" onClick={openConnectModal}>
                Manual steps
              </Button>
            ) : null}
            <Button variant="primary" size="sm" pill onClick={switchToFuji} disabled={isSwitching}>
              {isSwitching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : null}
              {isSwitching ? "Confirm in wallet…" : "Switch to Fuji"}
            </Button>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
