"use client";

import { useRef, useState } from "react";
import { AlertCircle, ImagePlus, Loader2 } from "lucide-react";
import { MediaPreviewGrid } from "@/components/social/MediaPreviewGrid";
import type { useLocalAttachments } from "@/hooks/useLocalAttachments";
import { SUPPORTED_IMAGE_TYPES } from "@/lib/storage/media";

/** Image picker + previews (reorder, replace, remove, alt text) for bounty dialogs. */
export function AttachmentField({
  attachments,
  max,
  disabled,
  maxAlt = 500,
}: {
  attachments: ReturnType<typeof useLocalAttachments>;
  max: number;
  disabled?: boolean;
  maxAlt?: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<string | null>(null);
  const [altEditing, setAltEditing] = useState<string | null>(null);
  const editing = attachments.items.find((item) => item.id === altEditing) ?? null;

  return (
    <div
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        if (!disabled && event.dataTransfer.files?.length) void attachments.add(event.dataTransfer.files);
      }}
    >
      <input
        ref={input}
        type="file"
        accept={SUPPORTED_IMAGE_TYPES.join(",")}
        multiple
        className="hidden"
        onChange={(event) => {
          const target = replaceTarget.current;
          replaceTarget.current = null;
          if (event.target.files) void attachments.add(event.target.files, target);
          event.target.value = "";
        }}
      />
      {attachments.items.length > 0 ? (
        <MediaPreviewGrid
          items={attachments.items}
          disabled={disabled}
          onRemove={(id) => {
            attachments.remove(id);
            if (altEditing === id) setAltEditing(null);
          }}
          onMove={attachments.move}
          onReplace={(id) => {
            replaceTarget.current = id;
            input.current?.click();
          }}
          onEditAlt={(id) => setAltEditing((current) => (current === id ? null : id))}
        />
      ) : null}

      {editing ? (
        <div className="mt-2 rounded-[var(--radius-card)] bg-surface p-3">
          <label className="font-display text-xs font-semibold text-foreground" htmlFor="attachment-alt">
            Image description (alt text)
          </label>
          <textarea
            id="attachment-alt"
            rows={2}
            maxLength={maxAlt}
            value={editing.alt}
            onChange={(event) => attachments.setAlt(editing.id, event.target.value)}
            className="mt-2 block w-full resize-none rounded-[var(--radius-control)] border border-border bg-sidebar px-3 py-2 text-sm text-foreground focus:border-primary/60 focus:outline-none"
          />
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => {
          replaceTarget.current = null;
          input.current?.click();
        }}
        disabled={disabled || attachments.preparing || attachments.items.length >= max}
        className="mt-2 inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-3 font-display text-[13px] font-medium text-primary-soft transition-colors hover:bg-primary-muted disabled:pointer-events-none disabled:opacity-40"
      >
        {attachments.preparing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-4 w-4" aria-hidden="true" />}
        Add images ({attachments.items.length}/{max})
      </button>

      {attachments.errors.length > 0 ? (
        <ul role="alert" className="mt-2 space-y-1 rounded-[var(--radius-control)] bg-destructive-muted px-3 py-2 text-xs text-destructive">
          {attachments.errors.map((message) => (
            <li key={message} className="flex gap-1.5">
              <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              {message}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
