"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { ImageOff } from "lucide-react";
import { IpfsImage } from "@/components/profile/IpfsImage";
import { PostMediaViewer } from "@/components/social/PostMediaViewer";
import { cn } from "@/lib/utils/cn";
import type { PostImageMedia } from "@/types/post";

/** Natural aspect ratio for a single image, clamped so very tall/wide images stay readable. */
export function singleImageRatio(width: number, height: number): number {
  if (!width || !height) return 16 / 10;
  return Math.min(2, Math.max(0.75, width / height));
}

/**
 * Shared layout for 1–4 images (published posts and composer previews):
 * 1 = natural proportions, 2 = two columns, 3 = one large + two stacked,
 * 4 = 2×2 grid. Rounded corners, thin gaps, no distortion (object-cover crop
 * in multi-image tiles only).
 */
export function MediaLayout({
  count,
  ratio,
  className,
  children,
}: {
  count: number;
  ratio?: number;
  className?: string;
  children: ReactNode;
}) {
  const style: CSSProperties = { aspectRatio: count === 1 ? String(ratio ?? 16 / 10) : "16 / 10" };
  return (
    <div
      style={style}
      className={cn(
        "grid w-full gap-0.5 overflow-hidden rounded-[18px] bg-surface",
        count === 1 && "grid-cols-1",
        count === 2 && "grid-cols-2",
        count >= 3 && "grid-cols-2 grid-rows-2",
        className
      )}
    >
      {children}
    </div>
  );
}

export function mediaTileClass(count: number, index: number): string {
  return cn("relative min-h-0 min-w-0 overflow-hidden bg-surface", count === 3 && index === 0 && "row-span-2");
}

export function MediaUnavailable({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-surface text-muted">
      <ImageOff className={compact ? "h-4 w-4" : "h-5 w-5"} aria-hidden="true" />
      {compact ? null : <span className="text-[11px]">Image unavailable</span>}
    </span>
  );
}

/** Published post images (IPFS) with a full-screen viewer. */
export function PostMediaGrid({ media, className }: { media: PostImageMedia[]; className?: string }) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  if (media.length === 0) return null;
  const count = Math.min(media.length, 4);
  const items = media.slice(0, 4);

  return (
    <>
      <MediaLayout count={count} ratio={singleImageRatio(items[0].width, items[0].height)} className={className}>
        {items.map((item, index) => (
          <button
            key={`${item.uri}-${index}`}
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setViewerIndex(index);
            }}
            className={cn(mediaTileClass(count, index), "cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring")}
            aria-label={item.alt ? `Open image: ${item.alt}` : `Open image ${index + 1} of ${count}`}
          >
            <IpfsImage
              uri={item.uri}
              alt={item.alt ?? ""}
              className="h-full w-full transition-transform duration-300 hover:scale-[1.015]"
              fallback={<MediaUnavailable compact={count > 2} />}
            />
            {item.alt ? (
              <span className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-background/75 px-1.5 py-0.5 font-display text-[10px] font-bold tracking-wide text-foreground backdrop-blur">
                ALT
              </span>
            ) : null}
          </button>
        ))}
      </MediaLayout>
      <PostMediaViewer media={items} index={viewerIndex} onIndexChange={setViewerIndex} />
    </>
  );
}
