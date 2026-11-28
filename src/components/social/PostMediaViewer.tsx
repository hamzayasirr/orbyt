"use client";

import { ChevronLeft, ChevronRight, ExternalLink, ImageOff, X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { IpfsImage } from "@/components/profile/IpfsImage";
import { resolveIpfsGatewayUrls } from "@/lib/storage/gateway";
import type { PostImageMedia } from "@/types/post";

const controlClass =
  "inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-background/70 text-foreground backdrop-blur transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";

/** Full-screen image viewer with keyboard (←/→/Esc) navigation and alt text. */
export function PostMediaViewer({
  media,
  index,
  onIndexChange,
}: {
  media: PostImageMedia[];
  index: number | null;
  onIndexChange: (index: number | null) => void;
}) {
  const open = index !== null && index >= 0 && index < media.length;
  const current = open ? media[index] : null;
  const original = current ? resolveIpfsGatewayUrls(current.uri)[0] : undefined;
  const go = (delta: number) => {
    if (index === null) return;
    const next = index + delta;
    if (next >= 0 && next < media.length) onIndexChange(next);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => (next ? null : onIndexChange(null))}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="orbyt-overlay fixed inset-0 z-50 bg-black/90" />
        <DialogPrimitive.Content
          className="orbyt-overlay fixed inset-0 z-50 flex flex-col focus-visible:outline-none"
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") go(1);
            if (event.key === "ArrowLeft") go(-1);
          }}
        >
          <DialogPrimitive.Title className="sr-only">Image {index !== null ? index + 1 : ""} of {media.length}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">{current?.alt || "Post image"}</DialogPrimitive.Description>
          <div className="flex items-center justify-between gap-2 p-3 sm:p-4">
            <span className="rounded-full bg-background/70 px-3 py-1 font-display text-xs font-semibold text-foreground backdrop-blur">
              {index !== null ? index + 1 : 0} / {media.length}
            </span>
            <div className="flex items-center gap-2">
              {original ? (
                <a href={original} target="_blank" rel="noopener noreferrer" className={controlClass} aria-label="Open original image">
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : null}
              <DialogPrimitive.Close className={controlClass} aria-label="Close image viewer">
                <X className="h-5 w-5" aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pb-3 sm:px-16">
            {current ? (
              <IpfsImage key={current.uri} uri={current.uri} alt={current.alt ?? ""} fit="contain" eager className="h-full w-full" fallback={<ViewerUnavailable />} />
            ) : null}
            {media.length > 1 ? (
              <>
                <button type="button" onClick={() => go(-1)} disabled={!index} className={`${controlClass} absolute left-3 top-1/2 -translate-y-1/2`} aria-label="Previous image">
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => go(1)}
                  disabled={index === null || index >= media.length - 1}
                  className={`${controlClass} absolute right-3 top-1/2 -translate-y-1/2`}
                  aria-label="Next image"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </>
            ) : null}
          </div>

          {current?.alt ? (
            <p className="mx-auto mb-4 max-w-2xl px-4 text-center text-sm leading-relaxed text-foreground-secondary">{current.alt}</p>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function ViewerUnavailable() {
  return (
    <span className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted">
      <ImageOff className="h-6 w-6" aria-hidden="true" />
      <span className="text-sm">This image isn&apos;t available right now.</span>
    </span>
  );
}
