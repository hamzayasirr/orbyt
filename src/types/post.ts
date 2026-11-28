/** On-chain post record (PostRegistry). Authoritative for id, author, time and URI. */
export interface OnChainPost {
  id: bigint;
  author: `0x${string}`;
  metadataURI: string;
  /** Unix seconds (block timestamp). */
  createdAt: number;
  /** Unix seconds, 0 if never updated. */
  updatedAt: number;
  hidden: boolean;
}

export type PostImageMimeType = "image/webp" | "image/jpeg" | "image/png";

export interface PostImageMedia {
  type: "image";
  uri: string;
  alt?: string;
  width: number;
  height: number;
  mimeType: PostImageMimeType;
}

export type PostMedia = PostImageMedia;

/** Post metadata v1 stored on IPFS. Untrusted presentation data. */
export interface PostMetadata {
  schemaVersion: 1;
  type: "post";
  text: string;
  media: PostMedia[];
}

export type PostMetadataState =
  | { status: "invalid_uri" }
  | { status: "loading" }
  | { status: "ok"; metadata: PostMetadata }
  | { status: "unavailable"; retry: () => void }
  | { status: "malformed"; retry: () => void }
  | { status: "unsupported" };
