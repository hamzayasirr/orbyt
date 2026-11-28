import sharp from "sharp";
import { checkImageBytes, IMAGE_RULES, type UploadCategory } from "@/lib/storage/media";

export type ImageProcessingError = "too_large" | "empty" | "unsupported_type" | "decode_failed" | "too_many_pixels";

export type ProcessedImage = { ok: true; bytes: Buffer; width: number; height: number; mime: "image/webp" } | { ok: false; error: ImageProcessingError };

/**
 * Server-side image pipeline (authoritative):
 * 1. size + magic-byte check (JPEG/PNG/WebP only; SVG/HTML/etc. rejected),
 * 2. full decode with sharp under a pixel limit (decompression-bomb guard),
 * 3. auto-orient, then resize: crop to exact dimensions ("cover": avatar,
 *    cover) or fit inside a max box keeping proportions ("inside": posts),
 * 4. re-encode as WebP. sharp drops EXIF/XMP/ICC metadata by default, so GPS
 *    location and camera data are removed before anything is published.
 */
export async function processProfileImage(input: Uint8Array, category: UploadCategory): Promise<ProcessedImage> {
  const rules = IMAGE_RULES[category];
  const check = checkImageBytes(input, rules.maxInputBytes);
  if (check) return { ok: false, error: check };

  let format: string | undefined;
  try {
    const meta = await sharp(input, { limitInputPixels: rules.maxInputPixels, failOn: "error" }).metadata();
    format = meta.format;
    if (!meta.width || !meta.height) return { ok: false, error: "decode_failed" };
    if (meta.width * meta.height > rules.maxInputPixels) return { ok: false, error: "too_many_pixels" };
  } catch (error) {
    const text = String((error as Error)?.message ?? "");
    return { ok: false, error: /pixel limit/i.test(text) ? "too_many_pixels" : "decode_failed" };
  }
  if (format !== "jpeg" && format !== "png" && format !== "webp") return { ok: false, error: "unsupported_type" };

  try {
    for (const quality of [82, 70, 58]) {
      const { data: bytes, info } = await sharp(input, { limitInputPixels: rules.maxInputPixels, failOn: "error" })
        .rotate()
        .resize(
          rules.width,
          rules.height,
          rules.fit === "cover" ? { fit: "cover", position: "centre" } : { fit: "inside", withoutEnlargement: true }
        )
        .webp({ quality, effort: 4 })
        .toBuffer({ resolveWithObject: true });
      if (bytes.length <= rules.maxOutputBytes) {
        return { ok: true, bytes, width: info.width, height: info.height, mime: "image/webp" };
      }
    }
    return { ok: false, error: "too_large" };
  } catch {
    return { ok: false, error: "decode_failed" };
  }
}
