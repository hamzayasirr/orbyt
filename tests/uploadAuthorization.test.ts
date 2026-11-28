import { describe, expect, it } from "vitest";
import type { WalletSession } from "@/lib/auth/session";
import { MemoryKvStore } from "@/lib/server/kv";
import { checkLimits, fixedWindowLimit } from "@/lib/server/rateLimit";
import { authorizeProfileUpload } from "@/lib/server/uploadAuthorization";

const session: WalletSession = {
  address: "0x1111111111111111111111111111111111111111",
  chainId: 43113,
  jti: "j1",
  expiresAt: Math.floor(Date.now() / 1000) + 3600,
};

describe("upload authorization", () => {
  it("rejects unauthenticated uploads", async () => {
    const result = await authorizeProfileUpload({ session: null, hasProfile: async () => true });
    expect(result.ok === false && result.denial.status).toBe(401);
  });

  it("rejects wallets without a registered profile", async () => {
    const result = await authorizeProfileUpload({ session, hasProfile: async () => false });
    expect(result.ok === false && result.denial.code).toBe("no_profile");
  });

  it("fails closed when the registry can't be read", async () => {
    const result = await authorizeProfileUpload({
      session,
      hasProfile: async () => {
        throw new Error("rpc down");
      },
    });
    expect(result.ok === false && result.denial.status).toBe(503);
  });

  it("authorizes the session wallet only", async () => {
    const seen: string[] = [];
    const result = await authorizeProfileUpload({
      session,
      hasProfile: async (address) => {
        seen.push(address);
        return true;
      },
    });
    expect(result).toEqual({ ok: true, address: session.address });
    expect(seen).toEqual([session.address]);
  });
});

describe("rate limiting (durable fixed window)", () => {
  it("blocks after the limit and resets after the window", async () => {
    let now = 0;
    const kv = new MemoryKvStore(() => now);
    for (let i = 0; i < 3; i += 1) expect((await fixedWindowLimit(kv, "k", 3, 60)).allowed).toBe(true);
    expect((await fixedWindowLimit(kv, "k", 3, 60)).allowed).toBe(false);
    now += 61_000;
    expect((await fixedWindowLimit(kv, "k", 3, 60)).allowed).toBe(true);
  });

  it("applies per-wallet and per-IP limits together", async () => {
    const kv = new MemoryKvStore();
    const checks = [
      { key: "upload:wallet:a", limit: 2, windowSeconds: 60 },
      { key: "upload:ip:1.2.3.4", limit: 5, windowSeconds: 60 },
    ];
    expect(await checkLimits(kv, checks)).toBeNull();
    expect(await checkLimits(kv, checks)).toBeNull();
    const blocked = await checkLimits(kv, checks);
    expect(blocked?.allowed).toBe(false);
    expect(blocked?.limit).toBe(2);
  });
});
