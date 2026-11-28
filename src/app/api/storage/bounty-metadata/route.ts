import { BOUNTY_ESCROW } from "@/config/bounties";
import { hasRegisteredProfile } from "@/lib/server/chain.server";
import { getPinataJwt } from "@/lib/server/env.server";
import { clientIp, isSameOrigin, jsonError, jsonOk, rateLimited, readRequestSession } from "@/lib/server/http.server";
import { checkLimits, RATE_LIMITS } from "@/lib/server/rateLimit";
import { authorizeProfileUpload } from "@/lib/server/uploadAuthorization";
import { getKvStore } from "@/lib/server/upstash.server";
import {
  bountyMetadataSchema,
  canonicalBountyJson,
  canonicalSubmissionJson,
  submissionMetadataSchema,
} from "@/lib/bounties/metadata";
import { toIpfsUri } from "@/lib/storage/ipfs";
import { StorageUploadError, uploadPublicJson } from "@/lib/storage/pinata.server";
import type { BountyMetadata, SubmissionMetadata } from "@/types/bounty";

const MAX_BODY_BYTES = 48 * 1024;

/**
 * Protected bounty / submission metadata publish (`type` = "bounty" or
 * "bounty-submission"). Same protection as every other upload: SIWE session,
 * registered profile, durable rate limits. Money, deadlines and ownership are
 * never in the document; they come from BountyEscrow.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError(403, "bad_origin", "Request origin not allowed.");
  const kv = getKvStore();
  if (!kv || !getPinataJwt()) return jsonError(503, "storage_unavailable", "Uploads aren't available right now.");
  if (!BOUNTY_ESCROW.address) return jsonError(503, "bounties_unavailable", "Bounties aren't available right now.");

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) return jsonError(413, "too_large", "This content is too large.");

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
      if (text.length > MAX_BODY_BYTES) return jsonError(413, "too_large", "This content is too large.");
      body = JSON.parse(text);
    } catch {
      return jsonError(400, "bad_request", "Invalid data.");
    }

    const type = (body as { type?: unknown } | null)?.type;
    let canonical: string;
    let kind: string;
    if (type === "bounty") {
      const parsed = bountyMetadataSchema.safeParse(body);
      if (!parsed.success) return jsonError(422, "invalid_metadata", parsed.error.issues[0]?.message ?? "Invalid bounty.");
      canonical = canonicalBountyJson(parsed.data as BountyMetadata);
      kind = "bounty-metadata";
    } else if (type === "bounty-submission") {
      const parsed = submissionMetadataSchema.safeParse(body);
      if (!parsed.success) return jsonError(422, "invalid_metadata", parsed.error.issues[0]?.message ?? "Invalid submission.");
      canonical = canonicalSubmissionJson(parsed.data as SubmissionMetadata);
      kind = "bounty-submission";
    } else {
      return jsonError(422, "invalid_metadata", "Unsupported content type.");
    }

    const cid = await uploadPublicJson(JSON.parse(canonical) as object, {
      name: `orbyt-${kind}.json`,
      keyvalues: { app: "orbyt", kind, wallet: auth.address.toLowerCase() },
    });
    return jsonOk({ cid, uri: toIpfsUri(cid) });
  } catch (error) {
    if (error instanceof StorageUploadError && error.code === "timeout") {
      return jsonError(504, "upload_timeout", "Publishing timed out. Please try again.");
    }
    return jsonError(502, "upload_failed", "Publishing failed. Please try again.");
  }
}
