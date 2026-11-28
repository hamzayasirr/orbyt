"use client";

import type { ReactNode } from "react";
import { Slot } from "radix-ui";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useWalletUi } from "@/components/providers/WalletUiProvider";

interface ComposeDialogProps {
  trigger: ReactNode;
  tooltip?: string;
  tooltipSide?: "top" | "right" | "bottom" | "left";
  tooltipClassName?: string;
}

/**
 * Create-post entry point (sidebar, home, mobile). Every trigger opens the
 * same app-wide PostComposerDialog, so only one composer can ever exist.
 */
export function ComposeDialog({ trigger, tooltip, tooltipSide = "right", tooltipClassName }: ComposeDialogProps) {
  const { setComposerOpen } = useWalletUi();
  const button = <Slot.Root onClick={() => setComposerOpen(true)}>{trigger}</Slot.Root>;

  if (!tooltip) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side={tooltipSide} className={tooltipClassName}>
        {tooltip}
      </TooltipContent>
    </Tooltip>
  );
}
