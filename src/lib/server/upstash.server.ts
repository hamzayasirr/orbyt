import "server-only";
import { Redis } from "@upstash/redis";
import { getAuthConfig } from "@/lib/server/env.server";
import type { KvStore } from "@/lib/server/kv";

/** Upstash Redis (REST) implementation — durable and shared across serverless instances. */
class UpstashKvStore implements KvStore {
  constructor(private redis: Redis) {}

  async setIfAbsent(key: string, value: string, ttlSeconds: number) {
    return (await this.redis.set(key, value, { nx: true, ex: ttlSeconds })) === "OK";
  }
  async set(key: string, value: string, ttlSeconds: number) {
    await this.redis.set(key, value, { ex: ttlSeconds });
  }
  async get(key: string) {
    const value = await this.redis.get<string>(key);
    return value === null || value === undefined ? null : String(value);
  }
  async getDel(key: string) {
    const value = await this.redis.getdel<string>(key);
    return value === null || value === undefined ? null : String(value);
  }
  async del(key: string) {
    await this.redis.del(key);
  }
  async incrWithTtl(key: string, ttlSeconds: number) {
    const count = await this.redis.incr(key);
    if (count === 1) await this.redis.expire(key, ttlSeconds);
    return count;
  }
}

let cached: KvStore | null = null;

/** Returns the durable store, or null when auth infrastructure isn't configured. */
export function getKvStore(): KvStore | null {
  const config = getAuthConfig();
  if (!config) return null;
  if (!cached) {
    cached = new UpstashKvStore(
      new Redis({ url: config.redisUrl, token: config.redisToken, automaticDeserialization: false })
    );
  }
  return cached;
}
