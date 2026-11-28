import { POST_LIMITS } from "@/config/posts";
import { detectImageType, IMAGE_RULES, MAX_SELECTED_FILE_BYTES } from "@/lib/storage/media";
import type { PostImageMimeType } from "@/types/post";

export type PrepareImageError = "too_large" | "unsupported_type" | "decode_failed" | "too_many_pixels";

export const PREPARE_IMAGE_MESSAGE: Record<PrepareImageError, string> = {
  too_large: "is too large (max 15 MB).",
  unsupported_type: "isn't a JPEG, PNG or WebP image.",
  decode_failed: "couldn't be read.",
  too_many_pixels: "has dimensions that are too large.",
};

export type PreparedImage = { ok: true; blob: Blob; width: number; height: number; mimeType: PostImageMimeType } | { ok: false; error: PrepareImageError };

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Browser-side preparation of a selected post image (no upload happens here):
 * checks size + real file type, decodes it, downsizes to the publishing limit
 * and re-encodes it (which also drops EXIF/GPS metadata). The server repeats
 * every check and re-encodes again; this keeps uploads small and fast.
 */
export async function preparePostImage(file: File): Promise<PreparedImage> {
  if (file.size > MAX_SELECTED_FILE_BYTES) return { ok: false, error: "too_large" };
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (!detectImageType(head)) return { ok: false, error: "unsupported_type" };

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return { ok: false, error: "decode_failed" };
  }
  try {
    if (bitmap.width * bitmap.height > IMAGE_RULES.post.maxInputPixels) return { ok: false, error: "too_many_pixels" };
    const scale = Math.min(1, POST_LIMITS.maxImageDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return { ok: false, error: "decode_failed" };
    context.drawImage(bitmap, 0, 0, width, height);

    const limit = IMAGE_RULES.post.maxInputBytes;
    let blob = await canvasToBlob(canvas, "image/webp", 0.88);
    // Some browsers can't encode WebP and silently return PNG.
    if (!blob || blob.type !== "image/webp" || blob.size > limit) blob = await canvasToBlob(canvas, "image/jpeg", 0.88);
    if (blob && blob.size > limit) blob = await canvasToBlob(canvas, "image/jpeg", 0.72);
    if (!blob) return { ok: false, error: "decode_failed" };
    if (blob.size > limit) return { ok: false, error: "too_large" };
    return { ok: true, blob, width, height, mimeType: blob.type as PostImageMimeType };
  } finally {
    bitmap.close();
  }
}
