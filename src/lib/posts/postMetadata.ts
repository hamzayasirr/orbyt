import { z } from "zod";
import { POST_LIMITS } from "@/config/posts";
import { parseIpfsUri } from "@/lib/storage/ipfs";
import type { PostImageMedia, PostMetadata } from "@/types/post";

/**
 * Post metadata v1 (IPFS JSON). Post-specific rules live here, separate from
 * the generic storage layer. Author, post ID and timestamp always come from
 * PostRegistry; any such fields in a document are ignored.
 *
 * Extensible: new media kinds (e.g. video) or post types become new schema
 * versions / union members. Unknown media kinds are rejected by v1.
 */
export const POST_SCHEMA_VERSION = 1 as const;

// C0/C1 controls except "\n", plus bidi overrides/isolates (spoofing).
export const UNSAFE_TEXT_CHARS = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F‪-‮⁦-⁩]/;
export const UNSAFE_ALT_CHARS = /[\u0000-\u001F\u007F-\u009F‪-‮⁦-⁩]/;

/** Length in Unicode code points (what users perceive as characters, emoji = 1+). */
export function textLength(value: string): number {
  return [...value].length;
}

/** Normalizes line endings, trims trailing spaces per line and outer blank lines. */
export function normalizePostText(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .replace(/\t/g, "  ")
    .trim();
}

export function normalizeAlt(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export const imageMediaSchema = z
  .object({
    type: z.literal("image"),
    uri: z.string().refine((value) => parseIpfsUri(value) !== null, "Images must be ipfs:// references."),
    alt: z
      .string()
      .refine((value) => textLength(value) <= POST_LIMITS.maxAltLength, `Image descriptions must be ${POST_LIMITS.maxAltLength} characters or fewer.`)
      .refine((value) => !UNSAFE_ALT_CHARS.test(value), "Image description contains unsupported characters.")
      .optional(),
    width: z.number().int().min(1).max(10_000),
    height: z.number().int().min(1).max(10_000),
    mimeType: z.enum(["image/webp", "image/jpeg", "image/png"]),
  })
  .strip();

export const postMetadataSchema = z
  .object({
    schemaVersion: z.literal(POST_SCHEMA_VERSION),
    type: z.literal("post"),
    text: z
      .string()
      .refine((value) => textLength(value) <= POST_LIMITS.maxTextLength, `Posts can be up to ${POST_LIMITS.maxTextLength} characters.`)
      .refine((value) => !UNSAFE_TEXT_CHARS.test(value), "Your post contains unsupported characters."),
    media: z.array(imageMediaSchema).max(POST_LIMITS.maxImages, `Posts can have up to ${POST_LIMITS.maxImages} images.`),
  })
  .strip()
  .refine((value) => value.text.trim().length > 0 || value.media.length > 0, {
    message: "Write something or add an image.",
    path: ["text"],
  });

export type PostMetadataParseResult =
  | { status: "ok"; metadata: PostMetadata }
  | { status: "unsupported"; version: unknown }
  | { status: "malformed"; issues: string[] };

/** Validates an untrusted document fetched from IPFS. Unknown keys are dropped. */
export function parsePostMetadata(input: unknown): PostMetadataParseResult {
  if (typeof input === "object" && input !== null && "schemaVersion" in input) {
    const version = (input as { schemaVersion: unknown }).schemaVersion;
    if (version !== POST_SCHEMA_VERSION) return { status: "unsupported", version };
  }
  const result = postMetadataSchema.safeParse(input);
  if (!result.success) return { status: "malformed", issues: result.error.issues.map((issue) => issue.message) };
  return { status: "ok", metadata: result.data as PostMetadata };
}

export interface PostDraftInput {
  text: string;
  media: Array<Omit<PostImageMedia, "type" | "alt"> & { alt?: string }>;
}

/**
 * Builds a canonical v1 document from composer input: normalizes text and alt
 * text, drops empty alts, validates. Identical input gives identical JSON.
 */
export function buildPostMetadata(draft: PostDraftInput): { ok: true; metadata: PostMetadata } | { ok: false; error: string } {
  const media: PostImageMedia[] = draft.media.map((item) => {
    const alt = item.alt ? normalizeAlt(item.alt) : "";
    return {
      type: "image",
      uri: item.uri,
      ...(alt ? { alt } : {}),
      width: item.width,
      height: item.height,
      mimeType: item.mimeType,
    };
  });
  const candidate = { schemaVersion: POST_SCHEMA_VERSION, type: "post", text: normalizePostText(draft.text), media };
  const result = postMetadataSchema.safeParse(candidate);
  if (!result.success) return { ok: false, error: result.error.issues[0]?.message ?? "Check your post." };
  return { ok: true, metadata: result.data as PostMetadata };
}

/** Stable JSON (fixed key order) used for upload, CID reuse and read-back comparison. */
export function canonicalPostJson(metadata: PostMetadata): string {
  return JSON.stringify({
    schemaVersion: metadata.schemaVersion,
    type: metadata.type,
    text: metadata.text,
    media: metadata.media.map((item) => {
      const ordered: Record<string, unknown> = { type: item.type, uri: item.uri };
      if (item.alt !== undefined) ordered.alt = item.alt;
      ordered.width = item.width;
      ordered.height = item.height;
      ordered.mimeType = item.mimeType;
      return ordered;
    }),
  });
}

/**
 * Client-side pre-publish validation of the composer state (before any upload).
 * Returns a user-facing error or null.
 */
export function validateComposerInput(text: string, imageCount: number, alts: string[]): string | null {
  const normalized = normalizePostText(text);
  if (!normalized && imageCount === 0) return "Write something or add an image.";
  if (textLength(normalized) > POST_LIMITS.maxTextLength) return `Posts can be up to ${POST_LIMITS.maxTextLength} characters.`;
  if (UNSAFE_TEXT_CHARS.test(normalized)) return "Your post contains unsupported characters.";
  if (imageCount > POST_LIMITS.maxImages) return `Posts can have up to ${POST_LIMITS.maxImages} images.`;
  for (const alt of alts) {
    if (textLength(normalizeAlt(alt)) > POST_LIMITS.maxAltLength) return `Image descriptions must be ${POST_LIMITS.maxAltLength} characters or fewer.`;
    if (UNSAFE_ALT_CHARS.test(alt.replace(/\s/g, " "))) return "An image description contains unsupported characters.";
  }
  return null;
}
