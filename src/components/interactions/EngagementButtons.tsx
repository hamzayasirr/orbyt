"use client";

import { useEffect, useState, type MouseEvent } from "react";
import Link from "next/link";
import { Heart, MessageCircle } from "lucide-react";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { useEngagement, useLikeAction } from "@/hooks/useInteractions";
import { useMyProfile } from "@/hooks/useSocialRegistry";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { cn } from "@/lib/utils/cn";

const base =
  "relative inline-flex cursor-pointer items-center gap-1.5 rounded-full font-display font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";
const sizes = { md: "h-9 px-3 text-[13px]", sm: "h-7 px-2 text-xs" };

/**
 * Like button for a post (0), bounty (1) or comment (2). The count and liked
 * state come from SocialInteractions; while a transaction confirms the heart
 * shows a clearly pending state (no count change until confirmed).
 */
export function LikeButton({ contentType, contentId, size = "md", className }: { contentType: number; contentId: bigint; size?: "md" | "sm"; className?: string }) {
  const ui = useWalletUi();
  const wallet = useWalletIdentity();
  const profile = useMyProfile();
  const engagement = useEngagement(contentType, contentId);
  const action = useLikeAction(contentType, contentId);
  const [pending, setPending] = useState<boolean | null>(null);
  const [pop, setPop] = useState(false);
  const { error, clearError } = action;

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(clearError, 4000);
    return () => clearTimeout(timer);
  }, [error, clearError]);
  useEffect(() => {
    if (!pop) return;
    const timer = setTimeout(() => setPop(false), 350);
    return () => clearTimeout(timer);
  }, [pop]);

  const unavailable = engagement.status !== "ready" && engagement.status !== "loading";
  const liked = pending ?? engagement.data?.liked ?? false;
  const count = engagement.data?.likeCount ?? 0;

  async function onClick(event: MouseEvent) {
    event.stopPropagation();
    event.preventDefault();
    if (unavailable || action.busy) return;
    if (!wallet.isConnected) return ui.openConnectModal();
    if (profile.status === "unregistered" || profile.status === "unsupported_network") return ui.setOnboardingOpen(true);
    if (!wallet.isSupportedNetwork) return ui.switchToFuji();
    const target = !(engagement.data?.liked ?? false);
    setPending(target);
    const result = await action.toggle(target);
    setPending(null);
    if (result) setPop(true);
  }

  return (
    <button
      type="button"
      onClick={(event) => void onClick(event)}
      disabled={unavailable}
      aria-pressed={liked}
      aria-busy={action.busy}
      aria-label={liked ? "Unlike" : "Like"}
      title={unavailable ? "Likes aren't available yet" : error?.message}
      className={cn(base, sizes[size], liked ? "text-primary-soft hover:bg-primary-muted" : "text-foreground-secondary hover:bg-surface-hover hover:text-primary-soft", className)}
    >
      <Heart
        className={cn(
          size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4",
          "motion-safe:transition-transform motion-safe:duration-200",
          liked && "fill-primary text-primary",
          action.busy && "motion-safe:animate-pulse opacity-70",
          pop && "motion-safe:scale-125"
        )}
        aria-hidden="true"
      />
      {count > 0 ? <span>{count}</span> : null}
      {error ? (
        <span role="alert" className="absolute left-0 top-full z-10 mt-1 w-max max-w-[220px] rounded-[var(--radius-control)] bg-destructive-muted px-2 py-1 text-left text-[11px] font-normal text-destructive">
          {error.message}
        </span>
      ) : null}
    </button>
  );
}

/** Comment count; opens the content's discussion section. */
export function CommentButton({ contentType, contentId, href, size = "md", className }: { contentType: number; contentId: bigint; href: string; size?: "md" | "sm"; className?: string }) {
  const engagement = useEngagement(contentType, contentId);
  const count = engagement.data?.commentCount ?? 0;
  return (
    <Link
      href={`${href}#discussion`}
      onClick={(event) => event.stopPropagation()}
      aria-label={`Comments${count ? ` (${count})` : ""}`}
      className={cn(base, sizes[size], "text-foreground-secondary hover:bg-surface-hover hover:text-foreground", className)}
    >
      <MessageCircle className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} aria-hidden="true" />
      {count > 0 ? <span>{count}</span> : null}
    </Link>
  );
}
