/**
 * Local, unpublished post drafts (text only). Keyed by chain + wallet so a
 * different wallet never inherits another wallet's draft. Images are not
 * stored (too large for localStorage). No secrets or keys are stored.
 */
export interface StoredDraft {
  text: string;
  savedAt: number;
}

const PREFIX = "orbyt:post-draft:v1";
const NOTICE_PREFIX = "orbyt:post-notice:v1";

export function draftKey(chainId: number, address: string): string {
  return `${PREFIX}:${chainId}:${address.toLowerCase()}`;
}

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadDraft(chainId: number, address: string, store: Storage | null = storage()): StoredDraft | null {
  if (!store) return null;
  try {
    const raw = store.getItem(draftKey(chainId, address));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDraft>;
    if (typeof parsed.text !== "string" || !parsed.text) return null;
    return { text: parsed.text.slice(0, 20_000), savedAt: Number(parsed.savedAt) || 0 };
  } catch {
    return null;
  }
}

export function saveDraft(chainId: number, address: string, text: string, store: Storage | null = storage()): void {
  if (!store) return;
  try {
    if (!text.trim()) store.removeItem(draftKey(chainId, address));
    else store.setItem(draftKey(chainId, address), JSON.stringify({ text, savedAt: Date.now() } satisfies StoredDraft));
  } catch {
    /* storage full or disabled: drafts are best-effort */
  }
}

export function clearDraft(chainId: number, address: string, store: Storage | null = storage()): void {
  try {
    store?.removeItem(draftKey(chainId, address));
  } catch {
    /* ignore */
  }
}

/** Whether this wallet has seen the "posts are public" notice. */
export function hasSeenPublishNotice(address: string, store: Storage | null = storage()): boolean {
  try {
    return store?.getItem(`${NOTICE_PREFIX}:${address.toLowerCase()}`) === "1";
  } catch {
    return false;
  }
}

export function markPublishNoticeSeen(address: string, store: Storage | null = storage()): void {
  try {
    store?.setItem(`${NOTICE_PREFIX}:${address.toLowerCase()}`, "1");
  } catch {
    /* ignore */
  }
}

/** Remembers the real publication tx hash for a post (this browser only). */
export function rememberPostTx(registry: string, postId: bigint, hash: string, store: Storage | null = storage()): void {
  try {
    store?.setItem(`orbyt:post-tx:v1:${registry.toLowerCase()}:${postId.toString()}`, hash);
  } catch {
    /* ignore */
  }
}

export function recallPostTx(registry: string, postId: bigint, store: Storage | null = storage()): `0x${string}` | null {
  try {
    const value = store?.getItem(`orbyt:post-tx:v1:${registry.toLowerCase()}:${postId.toString()}`);
    return value && /^0x[0-9a-fA-F]{64}$/.test(value) ? (value as `0x${string}`) : null;
  } catch {
    return null;
  }
}
