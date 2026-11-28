/**
 * Shared (client + server) media rules. The server re-validates everything;
 * the client uses the same rules only for instant feedback.
 */
export type UploadCategory = "avatar" | "cover" | "post" | "bounty";
export type SupportedImageType = "image/jpeg" | "image/png" | "image/webp";

export interface ImageCategoryRules {
  /** Output size after server processing: exact for "cover", maximum box for "inside". */
  width: number;
  height: number;
  /** "cover" crops to exactly width×height; "inside" keeps proportions within the box (no upscaling). */
  fit: "cover" | "inside";
  /** Max bytes accepted in the upload request (pre-processing). */
  maxInputBytes: number;
  /** Max bytes of the processed file published to IPFS. */
  maxOutputBytes: number;
  /** Reject decoded images above this many pixels (decompression-bomb guard). */
  maxInputPixels: number;
}

export const IMAGE_RULES: Record<UploadCategory, ImageCategoryRules> = {
  avatar: { width: 512, height: 512, fit: "cover", maxInputBytes: 4 * 1024 * 1024, maxOutputBytes: 2 * 1024 * 1024, maxInputPixels: 40_000_000 },
  cover: { width: 1500, height: 500, fit: "cover", maxInputBytes: 4 * 1024 * 1024, maxOutputBytes: 3 * 1024 * 1024, maxInputPixels: 40_000_000 },
  // Post attachments keep their proportions (longest side ≤ 2048 px).
  post: { width: 2048, height: 2048, fit: "inside", maxInputBytes: 4 * 1024 * 1024, maxOutputBytes: 3 * 1024 * 1024, maxInputPixels: 40_000_000 },
  // Bounty and submission attachments: same rules as post images.
  bounty: { width: 2048, height: 2048, fit: "inside", maxInputBytes: 4 * 1024 * 1024, maxOutputBytes: 3 * 1024 * 1024, maxInputPixels: 40_000_000 },
};

/** Selection limit before client-side cropping (cropped output is far smaller). */
export const MAX_SELECTED_FILE_BYTES = 15 * 1024 * 1024;

export const SUPPORTED_IMAGE_TYPES: readonly SupportedImageType[] = ["image/jpeg", "image/png", "image/webp"];

export function isUploadCategory(value: unknown): value is UploadCategory {
  return value === "avatar" || value === "cover" || value === "post" || value === "bounty";
}

/**
 * Detects the real image type from file signature bytes (magic numbers).
 * Returns null for anything else (SVG, HTML, GIF, executables...).
 */
export function detectImageType(bytes: Uint8Array): SupportedImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  )
    return "image/png";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  )
    return "image/webp";
  return null;
}

export type ImageCheckError = "too_large" | "empty" | "unsupported_type";

export function checkImageBytes(bytes: Uint8Array, maxBytes: number): ImageCheckError | null {
  if (bytes.length === 0) return "empty";
  if (bytes.length > maxBytes) return "too_large";
  if (!detectImageType(bytes)) return "unsupported_type";
  return null;
}

export const IMAGE_ERROR_MESSAGE: Record<ImageCheckError | "decode_failed" | "too_many_pixels", string> = {
  too_large: "That image is too large.",
  empty: "That file is empty.",
  unsupported_type: "Use a JPEG, PNG or WebP image.",
  decode_failed: "That image couldn't be read.",
  too_many_pixels: "That image's dimensions are too large.",
};
