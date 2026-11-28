"use client";

import { useState } from "react";
import { POST_LIMITS } from "@/config/posts";
import { linkifyText, linkLabel } from "@/lib/posts/linkify";
import { cn } from "@/lib/utils/cn";

const COLLAPSE_LINES = 10;

function needsCollapse(text: string): boolean {
  return text.length > POST_LIMITS.collapsedTextChars || text.split("\n").length > COLLAPSE_LINES;
}

/**
 * Post text rendered as plain text (React escapes everything; no HTML is ever
 * interpreted). Line breaks are preserved, safe http(s) links are clickable,
 * and long posts collapse behind "Show more" unless `full`.
 */
export function PostContent({ text, full = false, className }: { text: string; full?: boolean; className?: string }) {
  const [expanded, setExpanded] = useState(false);
  if (!text) return null;
  const collapsible = !full && needsCollapse(text);
  const collapsed = collapsible && !expanded;

  return (
    <div className={className}>
      <p
        className={cn(
          "whitespace-pre-wrap break-words text-foreground [overflow-wrap:anywhere]",
          full ? "text-[17px] leading-[1.6]" : "text-[15px] leading-[1.55]",
          collapsed && "line-clamp-[10]"
        )}
      >
        {linkifyText(text).map((segment, index) =>
          segment.kind === "link" ? (
            <a
              key={index}
              href={segment.href}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              onClick={(event) => event.stopPropagation()}
              className="text-primary-soft hover:underline"
              title={segment.href}
            >
              {linkLabel(segment.value)}
            </a>
          ) : (
            <span key={index}>{segment.value}</span>
          )
        )}
      </p>
      {collapsible ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            setExpanded((value) => !value);
          }}
          className="mt-1 cursor-pointer font-display text-sm font-semibold text-primary-soft hover:underline"
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      ) : null}
    </div>
  );
}
