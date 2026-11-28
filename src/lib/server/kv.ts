/**
 * Minimal durable key-value interface used for auth nonces, sessions and rate
 * limits. Production implementation: Upstash Redis (works across serverless
 * instances). Tests use an in-memory implementation. NEVER used for profile
 * content (the blockchain + IPFS are the sources of truth).
 */
export interface KvStore {
  /** SET key value NX EX ttl → true if it was set. */
  setIfAbsent(key: string, value: string, ttlSeconds: number): Promise<boolean>;
  /** SET key value EX ttl. */
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  get(key: string): Promise<string | null>;
  /** Atomic GETDEL (single-use consumption). */
  getDel(key: string): Promise<string | null>;
  del(key: string): Promise<void>;
  /** INCR key; on first increment set EXPIRE ttl. Returns the new count. */
  incrWithTtl(key: string, ttlSeconds: number): Promise<number>;
}

/** In-memory store for tests / local experiments only (not multi-instance safe). */
export class MemoryKvStore implements KvStore {
  private data = new Map<string, { value: string; expiresAt: number }>();
  constructor(private now: () => number = () => Date.now()) {}

  private read(key: string) {
    const entry = this.data.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= this.now()) {
      this.data.delete(key);
      return null;
    }
    return entry;
  }

  async setIfAbsent(key: string, value: string, ttlSeconds: number) {
    if (this.read(key)) return false;
    this.data.set(key, { value, expiresAt: this.now() + ttlSeconds * 1000 });
    return true;
  }
  async set(key: string, value: string, ttlSeconds: number) {
    this.data.set(key, { value, expiresAt: this.now() + ttlSeconds * 1000 });
  }
  async get(key: string) {
    return this.read(key)?.value ?? null;
  }
  async getDel(key: string) {
    const entry = this.read(key);
    this.data.delete(key);
    return entry?.value ?? null;
  }
  async del(key: string) {
    this.data.delete(key);
  }
  async incrWithTtl(key: string, ttlSeconds: number) {
    const entry = this.read(key);
    const next = (entry ? Number(entry.value) : 0) + 1;
    this.data.set(key, { value: String(next), expiresAt: entry?.expiresAt ?? this.now() + ttlSeconds * 1000 });
    return next;
  }
}
