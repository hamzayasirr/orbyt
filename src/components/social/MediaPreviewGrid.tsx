"use client";

import { ArrowLeft, ArrowRight, RefreshCw, X } from "lucide-react";
import { MediaLayout, mediaTileClass, singleImageRatio } from "@/components/social/PostMediaGrid";
import { cn } from "@/lib/utils/cn";

export interface LocalAttachment {
  id: string;
  name: string;
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
  mimeType: "image/webp" | "image/jpeg" | "image/png";
  alt: string;
}

const tileButton =
  "inline-flex h-7 cursor-pointer items-center justify-center gap-1 rounded-full bg-background/75 px-2 font-display text-[11px] font-semibold text-foreground backdrop-blur transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40";

/**
 * Unpublished attachment previews (local object URLs) using the same layout
 * as published posts. Per image: alt text, reorder, replace, remove.
 */
export function MediaPreviewGrid({
  items,
  disabled,
  onRemove,
  onMove,
  onReplace,
  onEditAlt,
}: {
  items: LocalAttachment[];
  disabled?: boolean;
  onRemove: (id: string) => void;
  onMove: (id: string, delta: -1 | 1) => void;
  onReplace: (id: string) => void;
  onEditAlt: (id: string) => void;
}) {
  if (items.length === 0) return null;
  const count = items.length;
  return (
    <MediaLayout count={count} ratio={singleImageRatio(items[0].width, items[0].height)}>
      {items.map((item, index) => (
        <div key={item.id} className={mediaTileClass(count, index)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
          <img src={item.previewUrl} alt={item.alt || `Attachment ${index + 1}`} className="h-full w-full object-cover" />
          <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-2">
            <button type="button" className={cn(tileButton, item.alt && "bg-primary text-primary-foreground hover:bg-primary-hover")} onClick={() => onEditAlt(item.id)} disabled={disabled} aria-label={`Edit description of image ${index + 1}`}>
              ALT
            </button>
            <button type="button" className={cn(tileButton, "w-7 px-0")} onClick={() => onRemove(item.id)} disabled={disabled} aria-label={`Remove image ${index + 1}`}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
            <button type="button" className={tileButton} onClick={() => onReplace(item.id)} disabled={disabled} aria-label={`Replace image ${index + 1}`}>
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              {count < 3 ? "Replace" : null}
            </button>
            {count > 1 ? (
              <span className="flex gap-1">
                <button type="button" className={cn(tileButton, "w-7 px-0")} onClick={() => onMove(item.id, -1)} disabled={disabled || index === 0} aria-label={`Move image ${index + 1} earlier`}>
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button type="button" className={cn(tileButton, "w-7 px-0")} onClick={() => onMove(item.id, 1)} disabled={disabled || index === count - 1} aria-label={`Move image ${index + 1} later`}>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            ) : null}
          </div>
        </div>
      ))}
    </MediaLayout>
  );
}
