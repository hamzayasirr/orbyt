import { BOUNTY_ESCROW } from "@/config/bounties";
import { POST_REGISTRY } from "@/config/posts";
import { processProfileImage } from "@/lib/server/imageProcessing";
import { hasRegisteredProfile } from "@/lib/server/chain.server";
import { getPinataJwt } from "@/lib/server/env.server";
import { clientIp, isSameOrigin, jsonError, jsonOk, rateLimited, readRequestSession } from "@/lib/server/http.server";
import { checkLimits, RATE_LIMITS } from "@/lib/server/rateLimit";
import { authorizeProfileUpload } from "@/lib/server/uploadAuthorization";
import { getKvStore } from "@/lib/server/upstash.server";
import { toIpfsUri } from "@/lib/storage/ipfs";
import { IMAGE_ERROR_MESSAGE, IMAGE_RULES, isUploadCategory } from "@/lib/storage/media";
import { StorageUploadError, uploadPublicFile } from "@/lib/storage/pinata.server";

const MAX_REQUEST_BYTES = Math.max(...Object.values(IMAGE_RULES).map((rule) => rule.maxInputBytes)) + 64 * 1024;

/**
 * Protected image upload (multipart: `file`, `category` = avatar|cover|post).
 * Requires a SIWE session + a registered profile; validates, re-encodes (EXIF
 * stripped) and publishes to public IPFS via Pinata. One image per request,
 * so multi-image posts upload each attachment separately.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError(403, "bad_origin", "Request origin not allowed.");
  const kv = getKvStore();
  if (!kv || !getPinataJwt()) return jsonError(503, "storage_unavailable", "Uploads aren't available right now.");

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (!declared || declared > MAX_REQUEST_BYTES) return jsonError(413, "too_large", IMAGE_ERROR_MESSAGE.too_large);

  try {
    const auth = await authorizeProfileUpload({ session: await readRequestSession(kv), hasProfile: hasRegisteredProfile });
    if (!auth.ok) return jsonError(auth.denial.status, auth.denial.code, auth.denial.message);

    const blocked = await checkLimits(kv, [
      { key: `upload:wallet:${auth.address.toLowerCase()}`, ...RATE_LIMITS.uploadPerWallet },
      { key: `upload:ip:${clientIp(request)}`, ...RATE_LIMITS.uploadPerIp },
    ]);
    if (blocked) return rateLimited(blocked);

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return jsonError(400, "bad_request", "Invalid upload.");
    }
    const category = form.get("category");
    const file = form.get("file");
    if (!isUploadCategory(category) || !(file instanceof Blob)) return jsonError(400, "bad_request", "Invalid upload.");
    if (category === "post" && !POST_REGISTRY.address) {
      return jsonError(503, "posts_unavailable", "Publishing isn't available right now.");
    }
    if (category === "bounty" && !BOUNTY_ESCROW.address) {
      return jsonError(503, "bounties_unavailable", "Bounties aren't available right now.");
    }
    if (file.size > IMAGE_RULES[category].maxInputBytes) return jsonError(413, "too_large", IMAGE_ERROR_MESSAGE.too_large);

    const processed = await processProfileImage(new Uint8Array(await file.arrayBuffer()), category);
    if (!processed.ok) return jsonError(422, processed.error, IMAGE_ERROR_MESSAGE[processed.error]);

    const cid = await uploadPublicFile(processed.bytes, processed.mime, {
      name: `orbyt-${category}.webp`,
      keyvalues: { app: "orbyt", kind: category === "post" ? "post-image" : category === "bounty" ? "bounty-image" : `profile-${category}`, wallet: auth.address.toLowerCase() },
    });
    return jsonOk({ cid, uri: toIpfsUri(cid), width: processed.width, height: processed.height, mimeType: processed.mime });
  } catch (error) {
    if (error instanceof StorageUploadError && error.code === "timeout") {
      return jsonError(504, "upload_timeout", "The upload timed out. Please try again.");
    }
    return jsonError(502, "upload_failed", "The upload failed. Please try again.");
  }
}
