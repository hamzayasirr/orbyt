"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { ChevronLeft, ChevronRight, PenSquare } from "lucide-react";
import { PRIMARY_NAV_ITEMS, type NavDestination } from "@/config/navigation";
import { BrandMark } from "@/components/layout/BrandMark";
import { NavIcon } from "@/components/layout/nav-icon";
import { ComposeDialog } from "@/components/layout/ComposeDialog";
import { ProfileSidebarPreview } from "@/components/layout/ProfileSidebarPreview";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { TACTILE_SPRING } from "@/lib/motion";
import { cn } from "@/lib/utils/cn";

/** Groups are separated by whitespace only (no labels), Lens-style. */
const NAV_GROUP_ORDER: readonly NavDestination["group"][] = [
  "primary",
  "finance",
  "account",
] as const;

function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Lens-inspired left navigation sidebar.
 * Icon rail on tablet (md..lg); full sidebar with manual collapse on desktop (lg+).
 */
export function AppSidebar() {
  const pathname = usePathname();
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);

  // `expanded` classes only apply at lg+; below lg the sidebar is always a rail.
  const showLabels = !desktopCollapsed;

  return (
    <aside
      aria-label="Primary navigation"
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col bg-background py-7 transition-[width] duration-200 ease-out md:flex",
        desktopCollapsed ? "w-[84px]" : "w-[84px] lg:w-[264px]"
      )}
    >
      {/* Brand + collapse control */}
      <div
        className={cn(
          "flex items-center gap-3 px-5",
          showLabels ? "flex-col lg:flex-row lg:justify-between lg:pl-7" : "flex-col"
        )}
      >
        <div className={cn(showLabels ? "lg:hidden" : "")}>
          <BrandMark compact />
        </div>
        {showLabels ? (
          <div className="hidden lg:block">
            <BrandMark />
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => setDesktopCollapsed((prev) => !prev)}
          aria-label={desktopCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!desktopCollapsed}
          className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-surface text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:inline-flex"
        >
          {desktopCollapsed ? (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Profile greeting / disconnected state */}
      <div className={cn("mt-9 px-4", showLabels ? "lg:px-6" : "")}>
        <ProfileSidebarPreview collapsed={desktopCollapsed} />
      </div>

      {/* Navigation groups */}
      <nav className="scrollbar-none mt-9 flex min-h-0 flex-1 flex-col gap-7 overflow-y-auto overscroll-contain">
        {NAV_GROUP_ORDER.map((groupKey) => {
          const items = PRIMARY_NAV_ITEMS.filter(
            (item) => item.enabled && item.group === groupKey
          );
          if (items.length === 0) return null;

          return (
            <ul key={groupKey} className="space-y-1">
              {items.map((item) => {
                const active = isRouteActive(pathname, item.href);

                return (
                  <li key={item.id}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Link
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "group relative flex items-center gap-4 py-3 text-nav-label transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                            showLabels
                              ? "justify-center px-4 lg:justify-start lg:pl-9 lg:pr-5"
                              : "justify-center px-4",
                            active
                              ? "text-primary-soft"
                              : "text-foreground-secondary hover:text-foreground"
                          )}
                        >
                          {active ? (
                            <motion.span
                              layoutId="sidebar-active-indicator"
                              transition={TACTILE_SPRING}
                              aria-hidden="true"
                              className="absolute inset-y-0 left-0 right-3 rounded-r-[var(--radius-button)] bg-gradient-to-r from-primary-muted to-primary-muted/20"
                            >
                              <span className="absolute inset-y-0 left-0 w-[3px] rounded-r-full bg-primary" />
                            </motion.span>
                          ) : null}

                          {active && showLabels ? (
                            <span
                              aria-hidden="true"
                              className="absolute left-5 top-1/2 hidden h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-primary lg:block"
                            />
                          ) : null}

                          <NavIcon
                            name={item.icon}
                            className={cn(
                              "relative z-10 h-[19px] w-[19px] shrink-0 transition-colors",
                              active
                                ? "text-primary"
                                : "text-foreground-secondary group-hover:text-foreground"
                            )}
                          />

                          {showLabels ? (
                            <span className="relative z-10 hidden truncate lg:inline">
                              {item.label}
                            </span>
                          ) : null}
                        </Link>
                      </TooltipTrigger>
                      <TooltipContent
                        side="right"
                        className={showLabels ? "lg:hidden" : undefined}
                      >
                        {item.label}
                      </TooltipContent>
                    </Tooltip>
                  </li>
                );
              })}
            </ul>
          );
        })}
      </nav>

      {/* Primary action + stage footer */}
      <div className={cn("mt-6 px-4", showLabels ? "lg:px-7" : "")}>
        <ComposeDialog
          tooltip="Create a Post"
          tooltipSide="right"
          tooltipClassName={showLabels ? "lg:hidden" : undefined}
          trigger={
            <button
              type="button"
              aria-label="Create post"
              className={cn(
                "group relative flex h-12 w-full cursor-pointer items-center justify-center gap-2.5 overflow-hidden rounded-[14px] bg-primary font-display text-[15px] font-semibold text-primary-foreground shadow-[0_8px_24px_-6px_rgba(255,55,199,0.45)] transition-[background-color,box-shadow,transform] duration-200 hover:bg-primary-hover hover:shadow-[0_10px_30px_-6px_rgba(255,55,199,0.55)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                showLabels ? "lg:justify-start lg:px-5" : ""
              )}
            >
              <PenSquare className="relative h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              {showLabels ? (
                <span className="relative hidden lg:inline">Create a Post</span>
              ) : null}
            </button>
          }
        />
      </div>
    </aside>
  );
}
