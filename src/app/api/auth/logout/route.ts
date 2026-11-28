import { cookies } from "next/headers";
import { revokeSession, SESSION_COOKIE } from "@/lib/auth/session";
import { isSameOrigin, jsonError, jsonOk, readRequestSession, sessionCookieOptions } from "@/lib/server/http.server";
import { getKvStore } from "@/lib/server/upstash.server";

/** Revokes the server-side session record and clears the cookie. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError(403, "bad_origin", "Request origin not allowed.");
  const kv = getKvStore();
  try {
    if (kv) {
      const session = await readRequestSession(kv);
      if (session) await revokeSession(kv, session.jti);
    }
  } finally {
    (await cookies()).set(SESSION_COOKIE, "", sessionCookieOptions(request, 0));
  }
  return jsonOk({ ok: true });
}
