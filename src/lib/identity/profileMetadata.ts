import { z } from "zod";
import { parseIpfsUri } from "@/lib/storage/ipfs";
import type { ProfileMetadata } from "@/types/profile";

/**
 * Profile metadata v1 (IPFS JSON). Profile-specific rules live here, separate
 * from the generic storage layer. Metadata is presentation-only and untrusted:
 * it can never set the username or owner (those come from SocialRegistry).
 */
export const PROFILE_SCHEMA_VERSION = 1 as const;
export const DISPLAY_NAME_MAX = 50;
export const BIO_MAX = 250;
export const WEBSITE_MAX = 200;

// C0/C1 control chars except tab/newline handled per field; also bidi overrides.
const CONTROL_NO_NEWLINE = /[\u0000-\u001F\u007F-\u009F‪-‮⁦-⁩]/;
const CONTROL_ALLOW_NEWLINE = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F‪-‮⁦-⁩]/;

export function normalizeDisplayName(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function normalizeBio(value: string): string {
  return value.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Accepts only absolute http(s) URLs without credentials. */
export function isSafeWebsite(value: string): boolean {
  if (value.length > WEBSITE_MAX) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password && url.hostname.includes(".");
  } catch {
    return false;
  }
}

/** Adds https:// when the user typed a bare domain like "example.com". */
export function normalizeWebsite(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

const ipfsImage = z
  .string()
  .refine((value) => parseIpfsUri(value) !== null, { message: "Must be a valid ipfs:// image reference." });

export const profileMetadataSchema = z
  .object({
    schemaVersion: z.literal(PROFILE_SCHEMA_VERSION),
    displayName: z
      .string()
      .max(DISPLAY_NAME_MAX, `Display name must be ${DISPLAY_NAME_MAX} characters or fewer.`)
      .refine((value) => !CONTROL_NO_NEWLINE.test(value), "Display name contains unsupported characters.")
      .refine((value) => value === normalizeDisplayName(value), "Display name has extra whitespace.")
      .optional(),
    bio: z
      .string()
      .max(BIO_MAX, `Bio must be ${BIO_MAX} characters or fewer.`)
      .refine((value) => !CONTROL_ALLOW_NEWLINE.test(value), "Bio contains unsupported characters.")
      .optional(),
    avatar: ipfsImage.optional(),
    coverImage: ipfsImage.optional(),
    website: z.string().refine(isSafeWebsite, "Website must be a valid http(s) URL.").optional(),
  })
  .strip();

export type MetadataParseResult =
  | { status: "ok"; metadata: ProfileMetadata }
  | { status: "unsupported"; version: unknown }
  | { status: "malformed"; issues: string[] };

/** Validates an untrusted document fetched from IPFS. Unknown keys are dropped. */
export function parseProfileMetadata(input: unknown): MetadataParseResult {
  if (typeof input === "object" && input !== null && "schemaVersion" in input) {
    const version = (input as { schemaVersion: unknown }).schemaVersion;
    if (version !== PROFILE_SCHEMA_VERSION) return { status: "unsupported", version };
  }
  const result = profileMetadataSchema.safeParse(input);
  if (!result.success) return { status: "malformed", issues: result.error.issues.map((issue) => issue.message) };
  return { status: "ok", metadata: result.data as ProfileMetadata };
}

export interface ProfileDraftFields {
  displayName: string;
  bio: string;
  website: string;
  avatar?: string;
  coverImage?: string;
}

/**
 * Builds a canonical v1 document from editor fields: normalizes text, drops
 * empty fields (so "removed" really means absent), and validates the result.
 * Key order is stable so identical drafts produce identical JSON (and CIDs).
 */
export function buildProfileMetadata(draft: ProfileDraftFields):
  | { ok: true; metadata: ProfileMetadata }
  | { ok: false; errors: Partial<Record<keyof ProfileDraftFields, string>> } {
  const displayName = normalizeDisplayName(draft.displayName);
  const bio = normalizeBio(draft.bio);
  const website = normalizeWebsite(draft.website);

  const candidate: Record<string, unknown> = { schemaVersion: PROFILE_SCHEMA_VERSION };
  if (displayName) candidate.displayName = displayName;
  if (bio) candidate.bio = bio;
  if (draft.avatar) candidate.avatar = draft.avatar;
  if (draft.coverImage) candidate.coverImage = draft.coverImage;
  if (website) candidate.website = website;

  const result = profileMetadataSchema.safeParse(candidate);
  if (!result.success) {
    const errors: Partial<Record<keyof ProfileDraftFields, string>> = {};
    for (const issue of result.error.issues) {
      const key = issue.path[0] as keyof ProfileDraftFields | undefined;
      if (key && !errors[key]) errors[key] = issue.message;
    }
    return { ok: false, errors };
  }
  return { ok: true, metadata: result.data as ProfileMetadata };
}

/** Stable JSON used for "did anything change?" comparisons. */
export function canonicalMetadataJson(metadata: ProfileMetadata): string {
  const ordered: Record<string, unknown> = { schemaVersion: metadata.schemaVersion };
  for (const key of ["displayName", "bio", "avatar", "coverImage", "website"] as const) {
    if (metadata[key] !== undefined) ordered[key] = metadata[key];
  }
  return JSON.stringify(ordered);
}
