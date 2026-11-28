import { describe, expect, it } from "vitest";
import {
  buildProfileMetadata,
  canonicalMetadataJson,
  isSafeWebsite,
  normalizeWebsite,
  parseProfileMetadata,
} from "@/lib/identity/profileMetadata";

const AVATAR = "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const COVER = "ipfs://QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG";

describe("parseProfileMetadata (untrusted IPFS input)", () => {
  it("accepts a valid v1 document and drops unknown keys", () => {
    const result = parseProfileMetadata({
      schemaVersion: 1,
      displayName: "Test Name",
      bio: "line one\nline two",
      avatar: AVATAR,
      website: "https://example.com",
      username: "spoofed", // must never override on-chain identity
      owner: "0x0000000000000000000000000000000000000001",
    });
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.metadata).not.toHaveProperty("username");
    expect(result.metadata).not.toHaveProperty("owner");
    expect(result.metadata.bio).toBe("line one\nline two");
  });

  it("flags unsupported schema versions separately", () => {
    expect(parseProfileMetadata({ schemaVersion: 2, displayName: "x" }).status).toBe("unsupported");
  });

  it("rejects malformed documents", () => {
    expect(parseProfileMetadata(null).status).toBe("malformed");
    expect(parseProfileMetadata("hello").status).toBe("malformed");
    expect(parseProfileMetadata({ displayName: "no version" }).status).toBe("malformed");
    expect(parseProfileMetadata({ schemaVersion: 1, avatar: "https://evil.example/a.png" }).status).toBe("malformed");
    expect(parseProfileMetadata({ schemaVersion: 1, website: "javascript:alert(1)" }).status).toBe("malformed");
    expect(parseProfileMetadata({ schemaVersion: 1, displayName: "a‮b" }).status).toBe("malformed");
    expect(parseProfileMetadata({ schemaVersion: 1, bio: "x".repeat(251) }).status).toBe("malformed");
  });
});

describe("field validation", () => {
  it("limits display name length and strips extra whitespace", () => {
    expect(buildProfileMetadata({ displayName: "  Alex   Morgan ", bio: "", website: "" })).toEqual({
      ok: true,
      metadata: { schemaVersion: 1, displayName: "Alex Morgan" },
    });
    const long = buildProfileMetadata({ displayName: "x".repeat(51), bio: "", website: "" });
    expect(long.ok).toBe(false);
  });

  it("supports Unicode display names but not control characters", () => {
    expect(buildProfileMetadata({ displayName: "Ĥamza 🚀", bio: "", website: "" }).ok).toBe(true);
    expect(buildProfileMetadata({ displayName: "bad\u0007name", bio: "", website: "" }).ok).toBe(false);
  });

  it("limits bio length and keeps line breaks", () => {
    expect(buildProfileMetadata({ displayName: "", bio: "x".repeat(251), website: "" }).ok).toBe(false);
    const ok = buildProfileMetadata({ displayName: "", bio: "a\r\nb", website: "" });
    expect(ok.ok && ok.metadata.bio).toBe("a\nb");
  });

  it("rejects unsafe website URLs and normalizes bare domains", () => {
    for (const unsafe of ["javascript:alert(1)", "data:text/html,hi", "ftp://example.com", "https://user:pass@example.com", "https://localhost"]) {
      expect(isSafeWebsite(unsafe)).toBe(false);
    }
    expect(normalizeWebsite("example.com")).toBe("https://example.com");
    expect(buildProfileMetadata({ displayName: "", bio: "", website: "example.com" })).toEqual({
      ok: true,
      metadata: { schemaVersion: 1, website: "https://example.com" },
    });
    expect(buildProfileMetadata({ displayName: "", bio: "", website: "javascript:alert(1)" }).ok).toBe(false);
  });
});

describe("metadata creation for edits", () => {
  it("removing an avatar/cover means the field is absent", () => {
    const built = buildProfileMetadata({ displayName: "A", bio: "", website: "", avatar: undefined, coverImage: undefined });
    expect(built.ok && built.metadata).toEqual({ schemaVersion: 1, displayName: "A" });
  });

  it("preserves unchanged media references", () => {
    const built = buildProfileMetadata({ displayName: "A", bio: "", website: "", avatar: AVATAR, coverImage: COVER });
    expect(built.ok && built.metadata.avatar).toBe(AVATAR);
    expect(built.ok && built.metadata.coverImage).toBe(COVER);
  });

  it("produces stable canonical JSON for change detection / CID reuse", () => {
    const a = canonicalMetadataJson({ schemaVersion: 1, website: "https://x.io", displayName: "A" });
    const b = canonicalMetadataJson({ displayName: "A", schemaVersion: 1, website: "https://x.io" });
    expect(a).toBe(b);
    expect(a).toBe('{"schemaVersion":1,"displayName":"A","website":"https://x.io"}');
  });
});
