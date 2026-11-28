/**
 * Splits plain post text into text and link segments. Only absolute http(s)
 * URLs without credentials become links; everything else stays plain text
 * (rendered by React, so markup is never interpreted).
 */
export type TextSegment = { kind: "text"; value: string } | { kind: "link"; value: string; href: string };

const URL_PATTERN = /\bhttps?:\/\/[^\s<>"'`]+/gi;
const TRAILING_PUNCTUATION = /[.,;:!?)\]}'"…]+$/;

export function toSafeHref(candidate: string): string | null {
  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    if (!url.hostname.includes(".") && url.hostname !== "localhost") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function linkifyText(text: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const start = match.index ?? 0;
    let raw = match[0];
    // Keep a closing paren if the URL itself contains an opening one.
    const trailing = raw.match(TRAILING_PUNCTUATION)?.[0] ?? "";
    if (trailing && !(trailing.startsWith(")") && raw.includes("("))) raw = raw.slice(0, raw.length - trailing.length);
    const href = toSafeHref(raw);
    if (!href) continue;
    if (start > cursor) segments.push({ kind: "text", value: text.slice(cursor, start) });
    segments.push({ kind: "link", value: raw, href });
    cursor = start + raw.length;
  }
  if (cursor < text.length) segments.push({ kind: "text", value: text.slice(cursor) });
  return segments;
}

/** Short display label for a link (host + path, truncated). */
export function linkLabel(value: string, max = 48): string {
  const label = value.replace(/^https?:\/\/(www\.)?/i, "");
  return label.length > max ? `${label.slice(0, max - 1)}…` : label;
}
