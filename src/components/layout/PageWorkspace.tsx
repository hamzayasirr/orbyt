"use client";

import type { ReactNode } from "react";
import { motion } from "motion/react";
import { AppHeader } from "@/components/layout/AppHeader";
import { ContextSidebar } from "@/components/layout/ContextSidebar";
import { fadeInUp } from "@/lib/motion";
import { cn } from "@/lib/utils/cn";

interface PageWorkspaceProps {
  title: string;
  description?: string;
  headerActions?: ReactNode;
  contextPanel?: ReactNode;
  /**
   * "feed" uses the Lens-inspired centered reading column (~640px) plus the
   * full-height contextual right column on xl+ viewports.
   * "workspace" widens the main area (~980px) for financial dashboards.
   */
  layoutMode?: "feed" | "workspace";
  children: ReactNode;
}

export function PageWorkspace({
  title,
  description,
  headerActions,
  contextPanel,
  layoutMode = "feed",
  children,
}: PageWorkspaceProps) {
  const isFeed = layoutMode === "feed";

  return (
    <div className="flex min-h-dvh w-full">
      <div className="min-w-0 flex-1 px-4 sm:px-6 lg:px-10">
        <div
          className={cn(
            "mx-auto w-full",
            isFeed ? "max-w-[640px]" : "max-w-[980px]"
          )}
        >
          <AppHeader
            title={title}
            description={description}
            actions={headerActions}
          />

          <motion.main
            variants={fadeInUp}
            initial="hidden"
            animate="visible"
            className="mt-4 min-w-0 pb-10"
          >
            {children}
          </motion.main>
        </div>
      </div>

      {isFeed ? <ContextSidebar>{contextPanel}</ContextSidebar> : null}
    </div>
  );
}
