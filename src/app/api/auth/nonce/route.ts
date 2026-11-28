import { issueNonce } from "@/lib/auth/siwe";
import { clientIp, isSameOrigin, jsonError, jsonOk, rateLimited } from "@/lib/server/http.server";
import { checkLimits, RATE_LIMITS } from "@/lib/server/rateLimit";
import { getKvStore } from "@/lib/server/upstash.server";

/** Issues a single-use SIWE nonce (5 min TTL). */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError(403, "bad_origin", "Request origin not allowed.");
  const kv = getKvStore();
  if (!kv) return jsonError(503, "auth_unavailable", "Sign-in isn't configured on this deployment.");

  try {
    const blocked = await checkLimits(kv, [{ key: `nonce:ip:${clientIp(request)}`, ...RATE_LIMITS.nonce }]);
    if (blocked) return rateLimited(blocked);
    return jsonOk({ nonce: await issueNonce(kv) });
  } catch {
    return jsonError(503, "auth_unavailable", "Sign-in is temporarily unavailable.");
  }
}
