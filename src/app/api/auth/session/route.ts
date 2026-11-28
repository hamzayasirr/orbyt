import { connection } from "next/server";
import { getAuthConfig } from "@/lib/server/env.server";
import { jsonOk, readRequestSession } from "@/lib/server/http.server";
import { getKvStore } from "@/lib/server/upstash.server";

/** Current wallet session (address + expiry only). */
export async function GET() {
  await connection(); // per-request: depends on the caller's cookie, never prerendered
  const kv = getKvStore();
  if (!kv || !getAuthConfig()) return jsonOk({ configured: false, session: null });
  try {
    const session = await readRequestSession(kv);
    return jsonOk({
      configured: true,
      session: session ? { address: session.address, expiresAt: session.expiresAt } : null,
    });
  } catch {
    return jsonOk({ configured: true, session: null });
  }
}
