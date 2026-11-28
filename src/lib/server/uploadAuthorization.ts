import type { WalletSession } from "@/lib/auth/session";

export type UploadDenial =
  | { status: 401; code: "unauthenticated"; message: string }
  | { status: 403; code: "no_profile"; message: string }
  | { status: 503; code: "registry_unavailable"; message: string };

/**
 * Upload policy for profile media/metadata: a verified wallet session AND a
 * registered SocialRegistry profile for that same wallet. The wallet is taken
 * from the server session only — never from the request body.
 */
export async function authorizeProfileUpload(params: {
  session: WalletSession | null;
  hasProfile: (address: `0x${string}`) => Promise<boolean>;
}): Promise<{ ok: true; address: `0x${string}` } | { ok: false; denial: UploadDenial }> {
  if (!params.session) {
    return { ok: false, denial: { status: 401, code: "unauthenticated", message: "Sign in with your wallet first." } };
  }
  let registered: boolean;
  try {
    registered = await params.hasProfile(params.session.address);
  } catch {
    return {
      ok: false,
      denial: { status: 503, code: "registry_unavailable", message: "Couldn't verify your profile on Avalanche Fuji." },
    };
  }
  if (!registered) {
    return { ok: false, denial: { status: 403, code: "no_profile", message: "Create your profile before uploading." } };
  }
  return { ok: true, address: params.session.address };
}
