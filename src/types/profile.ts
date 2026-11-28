/**
 * Identity vs presentation:
 * - `OnChainProfile` comes ONLY from SocialRegistry (authoritative owner + username).
 * - `ProfileMetadata` will come from an IPFS JSON document (Phase 4). It is
 *   untrusted presentation data and can never override owner or username.
 */

/** Authoritative identity read from SocialRegistry. */
export interface OnChainProfile {
  owner: `0x${string}`;
  username: string;
  /** "" when no metadata has been published yet. */
  metadataURI: string;
  /** Unix seconds from the registration block. */
  registeredAt: number;
}

/** Planned IPFS profile document (Phase 4). All fields optional except schemaVersion. */
export interface ProfileMetadata {
  schemaVersion: 1;
  displayName?: string;
  bio?: string;
  /** ipfs:// URI of an image. */
  avatar?: string;
  /** ipfs:// URI of an image. */
  coverImage?: string;
  website?: string;
}

/** What the UI renders: on-chain identity + optional, untrusted metadata. */
export interface ResolvedSocialProfile {
  identity: OnChainProfile;
  metadata: ProfileMetadata | null;
}

/** Profile state of the connected wallet. */
export type ProfileRegistrationState =
  | { status: "disconnected" }
  | { status: "unsupported_network" }
  | { status: "registry_unavailable"; reason: RegistryStatus }
  | { status: "loading" }
  | { status: "error"; retry: () => void }
  | { status: "unregistered"; address: `0x${string}` }
  | { status: "registered"; profile: OnChainProfile };

export type RegistryStatus =
  | "unconfigured"
  | "loading"
  | "no_contract"
  | "mismatch"
  | "rpc_error"
  | "ready";
