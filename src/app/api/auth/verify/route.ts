import { cookies } from "next/headers";
import { ACTIVE_CHAIN } from "@/config/chains";
import { createSession, SESSION_COOKIE, SESSION_TTL_SECONDS } from "@/lib/auth/session";
import { SIWE_FAILURE_MESSAGE, verifySiwe } from "@/lib/auth/siwe";
import { verifyWalletSignature } from "@/lib/server/chain.server";
import { getAuthConfig, getExpectedOrigin } from "@/lib/server/env.server";
import { clientIp, isSameOrigin, jsonError, jsonOk, rateLimited, sessionCookieOptions } from "@/lib/server/http.server";
import { checkLimits, RATE_LIMITS } from "@/lib/server/rateLimit";
import { getKvStore } from "@/lib/server/upstash.server";

/** Verifies a signed SIWE message and sets the HttpOnly session cookie. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError(403, "bad_origin", "Request origin not allowed.");
  const kv = getKvStore();
  const config = getAuthConfig();
  if (!kv || !config) return jsonError(503, "auth_unavailable", "Sign-in isn't configured on this deployment.");

  let body: { message?: unknown; signature?: unknown };
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "bad_request", "Invalid request.");
  }
  if (typeof body.message !== "string" || typeof body.signature !== "string") {
    return jsonError(400, "bad_request", "Invalid request.");
  }

  try {
    const blocked = await checkLimits(kv, [{ key: `verify:ip:${clientIp(request)}`, ...RATE_LIMITS.verify }]);
    if (blocked) return rateLimited(blocked);

    const expected = getExpectedOrigin(request);
    const result = await verifySiwe({
      kv,
      message: body.message,
      signature: body.signature,
      expected: { ...expected, chainId: ACTIVE_CHAIN.id },
      verifySignature: verifyWalletSignature,
    });
    if (!result.ok) return jsonError(401, result.reason, SIWE_FAILURE_MESSAGE[result.reason]);

    const { token, session } = await createSession({
      kv,
      secret: config.sessionSecret,
      address: result.address,
      chainId: ACTIVE_CHAIN.id,
    });
    (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions(request, SESSION_TTL_SECONDS));
    return jsonOk({ address: session.address, expiresAt: session.expiresAt });
  } catch {
    return jsonError(503, "auth_unavailable", "Sign-in is temporarily unavailable.");
  }
}
