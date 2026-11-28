import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { processProfileImage } from "@/lib/server/imageProcessing";
import { checkImageBytes, detectImageType, IMAGE_RULES } from "@/lib/storage/media";

const bytes = (...values: number[]) => new Uint8Array(values);

describe("file signature detection", () => {
  it("detects JPEG, PNG and WebP by magic bytes", () => {
    expect(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(detectImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(detectImageType(new TextEncoder().encode("RIFF\u0000\u0000\u0000\u0000WEBPVP8 "))).toBe("image/webp");
  });

  it("rejects SVG, HTML, GIF and executables regardless of extension", () => {
    expect(detectImageType(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(detectImageType(new TextEncoder().encode("<!doctype html><script>"))).toBeNull();
    expect(detectImageType(new TextEncoder().encode("GIF89a"))).toBeNull();
    expect(detectImageType(bytes(0x4d, 0x5a, 0x90, 0x00))).toBeNull(); // PE executable
  });

  it("enforces size limits", () => {
    const jpegHead = bytes(0xff, 0xd8, 0xff, 0xe0);
    expect(checkImageBytes(jpegHead, 3)).toBe("too_large");
    expect(checkImageBytes(new Uint8Array(), 100)).toBe("empty");
    expect(checkImageBytes(jpegHead, 100)).toBeNull();
  });
});

describe("server image processing (sharp)", () => {
  it("resizes an avatar to 512x512 WebP and strips EXIF (incl. GPS)", async () => {
    const input = await sharp({ create: { width: 900, height: 700, channels: 3, background: "#ff37c7" } })
      .withExif({ IFD0: { Make: "TestCam" }, IFD3: { GPSLatitude: "33/1 41/1 0/1", GPSLatitudeRef: "N" } })
      .jpeg()
      .toBuffer();
    expect((await sharp(input).metadata()).exif).toBeDefined();

    const result = await processProfileImage(new Uint8Array(input), "avatar");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const meta = await sharp(result.bytes).metadata();
    expect(meta.format).toBe("webp");
    expect([meta.width, meta.height]).toEqual([512, 512]);
    expect(meta.exif).toBeUndefined();
    expect(result.bytes.length).toBeLessThanOrEqual(IMAGE_RULES.avatar.maxOutputBytes);
  });

  it("produces a 1500x500 cover", async () => {
    const input = await sharp({ create: { width: 2000, height: 1200, channels: 3, background: "#1b1b20" } }).png().toBuffer();
    const result = await processProfileImage(new Uint8Array(input), "cover");
    expect(result.ok && [result.width, result.height]).toEqual([1500, 500]);
  });

  it("rejects corrupted images that only fake a signature", async () => {
    const fake = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5, 6]);
    expect(await processProfileImage(fake, "avatar")).toEqual({ ok: false, error: "decode_failed" });
  });

  it("rejects unsupported types and oversized uploads", async () => {
    const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#000" } }).gif().toBuffer();
    expect(await processProfileImage(new Uint8Array(gif), "avatar")).toEqual({ ok: false, error: "unsupported_type" });
    const big = new Uint8Array(IMAGE_RULES.avatar.maxInputBytes + 1);
    big.set([0xff, 0xd8, 0xff]);
    expect(await processProfileImage(big, "avatar")).toEqual({ ok: false, error: "too_large" });
  });

  it("rejects images above the pixel limit (decompression-bomb guard)", async () => {
    const huge = await sharp({ create: { width: 8000, height: 6000, channels: 3, background: "#000" } })
      .png({ compressionLevel: 9 })
      .toBuffer();
    const result = await processProfileImage(new Uint8Array(huge), "avatar");
    expect(result).toEqual({ ok: false, error: "too_many_pixels" });
  });
});
