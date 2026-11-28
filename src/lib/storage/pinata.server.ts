import "server-only";
import { PinataSDK } from "pinata";
import { getPinataGateway, getPinataJwt } from "@/lib/server/env.server";
import { parseCid } from "@/lib/storage/ipfs";

/**
 * Server-only Pinata client. Uploads always go to the PUBLIC IPFS network so
 * content is independently retrievable via any IPFS gateway. The JWT never
 * leaves the server; upstream errors are never forwarded to clients.
 */
const UPLOAD_TIMEOUT_MS = 30_000;

let client: PinataSDK | null = null;

function getClient(): PinataSDK | null {
  const jwt = getPinataJwt();
  if (!jwt) return null;
  if (!client) client = new PinataSDK({ pinataJwt: jwt, pinataGateway: getPinataGateway() });
  return client;
}

export function isPinataConfigured(): boolean {
  return getPinataJwt() !== null;
}

export class StorageUploadError extends Error {
  constructor(public readonly code: "not_configured" | "timeout" | "upstream" | "invalid_response") {
    super(code);
    this.name = "StorageUploadError";
  }
}

async function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new StorageUploadError("timeout")), UPLOAD_TIMEOUT_MS);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** UploadBuilder is a thenable; turn it into a real Promise so it can be raced against a timeout. */
function settle<T>(builder: PromiseLike<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => builder.then(resolve, reject));
}

function toCid(result: { cid?: string } | undefined): string {
  const cid = result?.cid ? parseCid(result.cid) : null;
  if (!cid) throw new StorageUploadError("invalid_response");
  return cid;
}

export interface UploadLabels {
  name: string;
  /** Small, non-sensitive labels for Pinata's dashboard (e.g. category, wallet). */
  keyvalues?: Record<string, string>;
}

/** Uploads bytes as a public IPFS file. Returns the real CID from Pinata. */
export async function uploadPublicFile(bytes: Uint8Array, mime: string, labels: UploadLabels): Promise<string> {
  const pinata = getClient();
  if (!pinata) throw new StorageUploadError("not_configured");
  const file = new File([new Uint8Array(bytes)], labels.name, { type: mime });
  try {
    const builder = pinata.upload.public.file(file).name(labels.name);
    const result = await withTimeout(settle(labels.keyvalues ? builder.keyvalues(labels.keyvalues) : builder));
    return toCid(result);
  } catch (error) {
    if (error instanceof StorageUploadError) throw error;
    throw new StorageUploadError("upstream");
  }
}

/** Uploads a JSON document as a public IPFS file. Returns the real CID. */
export async function uploadPublicJson(data: object, labels: UploadLabels): Promise<string> {
  const pinata = getClient();
  if (!pinata) throw new StorageUploadError("not_configured");
  try {
    const builder = pinata.upload.public.json(data).name(labels.name);
    const result = await withTimeout(settle(labels.keyvalues ? builder.keyvalues(labels.keyvalues) : builder));
    return toCid(result);
  } catch (error) {
    if (error instanceof StorageUploadError) throw error;
    throw new StorageUploadError("upstream");
  }
}
