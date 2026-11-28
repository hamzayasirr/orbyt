import { connection } from "next/server";
import { BOUNTY_ESCROW } from "@/config/bounties";
import { SOCIAL_INTERACTIONS } from "@/config/interactions";
import { POST_REGISTRY } from "@/config/posts";
import { SOCIAL_REGISTRY } from "@/config/registry";
import { getStorageAvailability } from "@/lib/server/env.server";
import { jsonOk } from "@/lib/server/http.server";

/** Whether uploads are configured (booleans/reasons only — no secrets). */
export async function GET() {
  await connection(); // reflect runtime configuration, never prerendered
  const storage = getStorageAvailability(Boolean(SOCIAL_REGISTRY.address));
  return jsonOk({
    ...storage,
    postsEnabled: storage.enabled && Boolean(POST_REGISTRY.address),
    bountiesEnabled: storage.enabled && Boolean(BOUNTY_ESCROW.address),
    commentsEnabled: storage.enabled && Boolean(SOCIAL_INTERACTIONS.address),
  });
}
