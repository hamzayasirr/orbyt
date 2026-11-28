import { SOCIAL_INTERACTIONS } from "@/config/interactions";
import { hasRegisteredProfile } from "@/lib/server/chain.server";
import { getPinataJwt } from "@/lib/server/env.server";
import { clientIp, isSameOrigin, jsonError, jsonOk, rateLimited, readRequestSession } from "@/lib/server/http.server";
import { checkLimits, RATE_LIMITS } from "@/lib/server/rateLimit";
import { authorizeProfileUpload } from "@/lib/server/uploadAuthorization";
import { getKvStore } from "@/lib/server/upstash.server";
import { canonicalCommentJson, commentMetadataSchema, type CommentMetadata } from "@/lib/interactions/metadata";
import { toIpfsUri } from "@/lib/storage/ipfs";
import { StorageUploadError, uploadPublicJson } from "@/lib/storage/pinata.server";

const MAX_BODY_BYTES = 8 * 1024;

/**
 * Protected comment/reply metadata publish (text only). Same protection as
 * all uploads: SIWE session + registered profile + durable rate limits.
 * Author, parent and thread come from the SocialInteractions transaction.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError(403, "bad_origin", "Request origin not allowed.");
  const kv = getKvStore();
  if (!kv || !getPinataJwt()) return jsonError(503, "storage_unavailable", "Uploads aren't available right now.");
  if (!SOCIAL_INTERACTIONS.address) return jsonError(503, "interactions_unavailable", "Comments aren't available right now.");

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) return jsonError(413, "too_large", "This comment is too long.");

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
      if (text.length > MAX_BODY_BYTES) return jsonError(413, "too_large", "This comment is too long.");
      body = JSON.parse(text);
    } catch {
      return jsonError(400, "bad_request", "Invalid comment.");
    }
    const parsed = commentMetadataSchema.safeParse(body);
    if (!parsed.success) return jsonError(422, "invalid_metadata", parsed.error.issues[0]?.message ?? "Invalid comment.");

    const cid = await uploadPublicJson(JSON.parse(canonicalCommentJson(parsed.data as CommentMetadata)) as object, {
      name: "orbyt-comment.json",
      keyvalues: { app: "orbyt", kind: "comment", wallet: auth.address.toLowerCase() },
    });
    return jsonOk({ cid, uri: toIpfsUri(cid) });
  } catch (error) {
    if (error instanceof StorageUploadError && error.code === "timeout") return jsonError(504, "upload_timeout", "Publishing timed out. Please try again.");
    return jsonError(502, "upload_failed", "Publishing failed. Please try again.");
  }
}
