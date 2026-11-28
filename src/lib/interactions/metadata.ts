import { z } from "zod";
import { COMMENT_LIMITS } from "@/config/interactions";
import { normalizePostText, textLength, UNSAFE_TEXT_CHARS } from "@/lib/posts/postMetadata";

/**
 * Comment metadata v1 (IPFS JSON), shared by comments and replies. Text only.
 * Author, parent content, thread and timestamp always come from
 * SocialInteractions; any such fields in a document are ignored.
 */
export interface CommentMetadata {
  schemaVersion: 1;
  type: "comment";
  text: string;
}

export const commentMetadataSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal("comment"),
    text: z
      .string()
      .refine((v) => v.trim().length > 0, "Write a comment first.")
      .refine((v) => textLength(v) <= COMMENT_LIMITS.maxTextLength, `Comments can be up to ${COMMENT_LIMITS.maxTextLength} characters.`)
      .refine((v) => !UNSAFE_TEXT_CHARS.test(v), "Your comment contains unsupported characters."),
  })
  .strip();

export type CommentParseResult = { status: "ok"; value: CommentMetadata } | { status: "unsupported" } | { status: "malformed" };

export function parseCommentMetadata(input: unknown): CommentParseResult {
  if (typeof input === "object" && input !== null) {
    const doc = input as { schemaVersion?: unknown; type?: unknown };
    if ("schemaVersion" in doc && doc.schemaVersion !== 1) return { status: "unsupported" };
    if ("type" in doc && doc.type !== "comment") return { status: "malformed" };
  }
  const result = commentMetadataSchema.safeParse(input);
  return result.success ? { status: "ok", value: result.data as CommentMetadata } : { status: "malformed" };
}

export function buildCommentMetadata(text: string): { ok: true; metadata: CommentMetadata } | { ok: false; error: string } {
  const result = commentMetadataSchema.safeParse({ schemaVersion: 1, type: "comment", text: normalizePostText(text) });
  return result.success ? { ok: true, metadata: result.data as CommentMetadata } : { ok: false, error: result.error.issues[0]?.message ?? "Check your comment." };
}

export function canonicalCommentJson(metadata: CommentMetadata): string {
  return JSON.stringify({ schemaVersion: metadata.schemaVersion, type: metadata.type, text: metadata.text });
}
