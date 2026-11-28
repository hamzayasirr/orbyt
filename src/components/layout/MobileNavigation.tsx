"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { PenSquare } from "lucide-react";
import { PRIMARY_NAV_ITEMS } from "@/config/navigation";
import { NavIcon } from "@/components/layout/nav-icon";
import { ComposeDialog } from "@/components/layout/ComposeDialog";
import { TACTILE_SPRING } from "@/lib/motion";
import { cn } from "@/lib/utils/cn";

function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function getMobileShortLabel(id: string, label: string): string {
  if (id === "bounties") return "Bounties";
  return label;
}

/**
 * Fixed mobile bottom navigation bar with accessible touch targets and a
 * dedicated Create Post action trigger.
 */
export function MobileNavigation() {
  const pathname = usePathname();
  const activeItems = PRIMARY_NAV_ITEMS.filter((item) => item.enabled);

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed inset-x-0 bottom-0 z-40 border-t border-border-subtle bg-sidebar/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 items-center px-2 py-1.5">
        {activeItems.slice(0, 2).map((item) => {
          const active = isRouteActive(pathname, item.href);
          return (
            <MobileNavItem
              key={item.id}
              href={item.href}
              icon={item.icon}
              label={getMobileShortLabel(item.id, item.label)}
              active={active}
            />
          );
        })}

        <div className="flex items-center justify-center">
          <ComposeDialog
            trigger={
              <button
                type="button"
                aria-label="Create post"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_6px_20px_rgba(255,55,199,0.25)] transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                <PenSquare className="h-4 w-4" aria-hidden="true" />
              </button>
            }
          />
        </div>

        {activeItems.slice(2).map((item) => {
          const active = isRouteActive(pathname, item.href);
          return (
            <MobileNavItem
              key={item.id}
              href={item.href}
              icon={item.icon}
              label={getMobileShortLabel(item.id, item.label)}
              active={active}
            />
          );
        })}
      </div>
    </nav>
  );
}

interface MobileNavItemProps {
  href: string;
  icon: (typeof PRIMARY_NAV_ITEMS)[number]["icon"];
  label: string;
  active: boolean;
}

function MobileNavItem({ href, icon, label, active }: MobileNavItemProps) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-[var(--radius-button)] px-1 py-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active ? "text-foreground" : "text-foreground-secondary hover:text-foreground"
      )}
    >
      <NavIcon
        name={icon}
        className={cn("h-[18px] w-[18px]", active ? "text-primary-soft" : "")}
      />
      <span className="font-display text-[11px] font-medium leading-none">
        {label}
      </span>
      {active ? (
        <motion.span
          layoutId="mobile-nav-dot"
          transition={TACTILE_SPRING}
          aria-hidden="true"
          className="absolute bottom-0.5 h-1 w-4 rounded-full bg-primary"
        />
      ) : null}
    </Link>
  );
}
