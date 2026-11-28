import { POST_REGISTRY } from "@/config/posts";
import { hasRegisteredProfile } from "@/lib/server/chain.server";
import { getPinataJwt } from "@/lib/server/env.server";
import { clientIp, isSameOrigin, jsonError, jsonOk, rateLimited, readRequestSession } from "@/lib/server/http.server";
import { checkLimits, RATE_LIMITS } from "@/lib/server/rateLimit";
import { authorizeProfileUpload } from "@/lib/server/uploadAuthorization";
import { getKvStore } from "@/lib/server/upstash.server";
import { canonicalPostJson, postMetadataSchema } from "@/lib/posts/postMetadata";
import { toIpfsUri } from "@/lib/storage/ipfs";
import { StorageUploadError, uploadPublicJson } from "@/lib/storage/pinata.server";
import type { PostMetadata } from "@/types/post";

const MAX_BODY_BYTES = 32 * 1024;

/**
 * Protected post metadata publish. Same protection as profile uploads (SIWE
 * session + registered profile + durable rate limits). The body is validated
 * against the post v1 schema (unknown keys dropped) and uploaded as canonical
 * JSON to public IPFS. Authorship is NOT in the document: it comes from the
 * PostRegistry transaction sender.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError(403, "bad_origin", "Request origin not allowed.");
  const kv = getKvStore();
  if (!kv || !getPinataJwt()) return jsonError(503, "storage_unavailable", "Uploads aren't available right now.");
  if (!POST_REGISTRY.address) return jsonError(503, "posts_unavailable", "Publishing isn't available right now.");

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) return jsonError(413, "too_large", "This post is too large.");

  try {
    const auth = await authorizeProfileUpload({ session: await readRequestSession(kv), hasProfile: hasRegisteredProfile });
    if (!auth.ok) return jsonError(auth.denial.status, auth.denial.code, auth.denial.message);

    const blocked = await checkLimits(kv, [
      { key: `upload:wallet:${auth.address.toLowerCase()}`, ...RATE_LIMITS.uploadPerWallet },
      { key: `upload:ip:${clientIp(request)}`, ...RATE_LIMITS.uploadPerIp },
    ]);
    if (blocked) return rateLimited(blocked);

    let body: unknown;
    try {
      const text = await request.text();
      if (text.length > MAX_BODY_BYTES) return jsonError(413, "too_large", "This post is too large.");
      body = JSON.parse(text);
    } catch {
      return jsonError(400, "bad_request", "Invalid post data.");
    }
    const parsed = postMetadataSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(422, "invalid_metadata", parsed.error.issues[0]?.message ?? "Invalid post data.");
    }

    const canonical = JSON.parse(canonicalPostJson(parsed.data as PostMetadata)) as object;
    const cid = await uploadPublicJson(canonical, {
      name: "orbyt-post.json",
      keyvalues: { app: "orbyt", kind: "post-metadata", wallet: auth.address.toLowerCase() },
    });
    return jsonOk({ cid, uri: toIpfsUri(cid) });
  } catch (error) {
    if (error instanceof StorageUploadError && error.code === "timeout") {
      return jsonError(504, "upload_timeout", "Publishing timed out. Please try again.");
    }
    return jsonError(502, "upload_failed", "Publishing failed. Please try again.");
  }
}
