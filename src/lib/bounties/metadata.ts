import { z } from "zod";
import { BOUNTY_LIMITS } from "@/config/bounties";
import { toSafeHref } from "@/lib/posts/linkify";
import { imageMediaSchema, normalizeAlt, normalizePostText, textLength, UNSAFE_ALT_CHARS, UNSAFE_TEXT_CHARS } from "@/lib/posts/postMetadata";
import type { PostImageMedia } from "@/types/post";
import type { BountyMetadata, SubmissionMetadata } from "@/types/bounty";

/**
 * Bounty + submission metadata v1 (IPFS JSON). Presentation only: reward,
 * deadlines, ownership and payout status always come from BountyEscrow.
 */
const safeLink = z
  .string()
  .max(BOUNTY_LIMITS.maxLinkLength, "Links must be 500 characters or fewer.")
  .refine((value) => toSafeHref(value) !== null, "Links must be valid http(s) URLs.");

export const bountyMetadataSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal("bounty"),
    title: z
      .string()
      .refine((v) => v.trim().length > 0, "Add a title.")
      .refine((v) => textLength(v) <= BOUNTY_LIMITS.maxTitleLength, `Titles can be up to ${BOUNTY_LIMITS.maxTitleLength} characters.`)
      .refine((v) => !UNSAFE_ALT_CHARS.test(v), "The title contains unsupported characters."),
    description: z
      .string()
      .refine((v) => v.trim().length > 0, "Describe the task.")
      .refine(
        (v) => textLength(v) <= BOUNTY_LIMITS.maxDescriptionLength,
        `Descriptions can be up to ${BOUNTY_LIMITS.maxDescriptionLength} characters.`
      )
      .refine((v) => !UNSAFE_TEXT_CHARS.test(v), "The description contains unsupported characters."),
    category: z.string().min(1).max(40).refine((v) => !UNSAFE_ALT_CHARS.test(v), "Invalid category."),
    media: z.array(imageMediaSchema).max(BOUNTY_LIMITS.maxImages, `Up to ${BOUNTY_LIMITS.maxImages} images.`),
  })
  .strip();

export const submissionMetadataSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal("bounty-submission"),
    text: z
      .string()
      .refine(
        (v) => textLength(v) <= BOUNTY_LIMITS.maxSubmissionTextLength,
        `Submissions can be up to ${BOUNTY_LIMITS.maxSubmissionTextLength} characters.`
      )
      .refine((v) => !UNSAFE_TEXT_CHARS.test(v), "Your submission contains unsupported characters."),
    media: z.array(imageMediaSchema).max(BOUNTY_LIMITS.maxImages, `Up to ${BOUNTY_LIMITS.maxImages} images.`),
    links: z.array(safeLink).max(BOUNTY_LIMITS.maxLinks, `Up to ${BOUNTY_LIMITS.maxLinks} links.`),
  })
  .strip()
  .refine((v) => v.text.trim().length > 0 || v.media.length > 0 || v.links.length > 0, {
    message: "Add text, an image or a link.",
    path: ["text"],
  });

export type DocParseResult<T> = { status: "ok"; value: T } | { status: "unsupported" } | { status: "malformed" };

function parseVersioned<T>(input: unknown, schema: z.ZodType, type: string): DocParseResult<T> {
  if (typeof input === "object" && input !== null) {
    const doc = input as { schemaVersion?: unknown; type?: unknown };
    if ("schemaVersion" in doc && doc.schemaVersion !== 1) return { status: "unsupported" };
    if ("type" in doc && doc.type !== type) return { status: "malformed" };
  }
  const result = schema.safeParse(input);
  return result.success ? { status: "ok", value: result.data as T } : { status: "malformed" };
}

export const parseBountyMetadata = (input: unknown) => parseVersioned<BountyMetadata>(input, bountyMetadataSchema, "bounty");
export const parseSubmissionMetadata = (input: unknown) =>
  parseVersioned<SubmissionMetadata>(input, submissionMetadataSchema, "bounty-submission");

type MediaInput = Omit<PostImageMedia, "type" | "alt"> & { alt?: string };

function buildMedia(media: MediaInput[]): PostImageMedia[] {
  return media.map((item) => {
    const alt = item.alt ? normalizeAlt(item.alt) : "";
    return { type: "image", uri: item.uri, ...(alt ? { alt } : {}), width: item.width, height: item.height, mimeType: item.mimeType };
  });
}

function mediaJson(media: PostImageMedia[]) {
  return media.map((item) => {
    const ordered: Record<string, unknown> = { type: item.type, uri: item.uri };
    if (item.alt !== undefined) ordered.alt = item.alt;
    ordered.width = item.width;
    ordered.height = item.height;
    ordered.mimeType = item.mimeType;
    return ordered;
  });
}

export function normalizeTitle(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** Accepts bare domains ("example.com/work") by adding https://. */
export function normalizeLink(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function buildBountyMetadata(draft: { title: string; description: string; category: string; media: MediaInput[] }):
  | { ok: true; metadata: BountyMetadata }
  | { ok: false; error: string } {
  const candidate = {
    schemaVersion: 1,
    type: "bounty",
    title: normalizeTitle(draft.title),
    description: normalizePostText(draft.description),
    category: draft.category,
    media: buildMedia(draft.media),
  };
  const result = bountyMetadataSchema.safeParse(candidate);
  return result.success ? { ok: true, metadata: result.data as BountyMetadata } : { ok: false, error: result.error.issues[0]?.message ?? "Check the bounty details." };
}

export function buildSubmissionMetadata(draft: { text: string; media: MediaInput[]; links: string[] }):
  | { ok: true; metadata: SubmissionMetadata }
  | { ok: false; error: string } {
  const candidate = {
    schemaVersion: 1,
    type: "bounty-submission",
    text: normalizePostText(draft.text),
    media: buildMedia(draft.media),
    links: draft.links.map(normalizeLink).filter(Boolean),
  };
  const result = submissionMetadataSchema.safeParse(candidate);
  return result.success ? { ok: true, metadata: result.data as SubmissionMetadata } : { ok: false, error: result.error.issues[0]?.message ?? "Check your submission." };
}

export function canonicalBountyJson(m: BountyMetadata): string {
  return JSON.stringify({ schemaVersion: m.schemaVersion, type: m.type, title: m.title, description: m.description, category: m.category, media: mediaJson(m.media) });
}

export function canonicalSubmissionJson(m: SubmissionMetadata): string {
  return JSON.stringify({ schemaVersion: m.schemaVersion, type: m.type, text: m.text, media: mediaJson(m.media), links: m.links });
}
