import { describe, expect, it } from "vitest";
import { verifyMessage } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { createSiweMessage } from "viem/siwe";
import { createSession, readSession, revokeSession, SESSION_TTL_SECONDS } from "@/lib/auth/session";
import { issueNonce, verifySiwe, type SignatureVerifier } from "@/lib/auth/siwe";
import { MemoryKvStore } from "@/lib/server/kv";

// Test-only throwaway keys generated at runtime (never real wallets).
const account = privateKeyToAccount(generatePrivateKey());
const other = privateKeyToAccount(generatePrivateKey());
const expected = { domain: "orbyt.test", origin: "https://orbyt.test", chainId: 43113 };
const verifySignature: SignatureVerifier = (args) => verifyMessage(args);
const SECRET = "test-secret-test-secret-test-secret-123";

async function signedMessage(kv: MemoryKvStore, overrides: Partial<Parameters<typeof createSiweMessage>[0]> = {}, signer = account) {
  const nonce = await issueNonce(kv);
  const now = new Date();
  const message = createSiweMessage({
    domain: expected.domain,
    uri: expected.origin,
    address: account.address,
    chainId: 43113,
    nonce,
    version: "1",
    issuedAt: now,
    expirationTime: new Date(now.getTime() + 5 * 60_000),
    ...overrides,
  });
  return { message, signature: await signer.signMessage({ message }) };
}

describe("SIWE verification", () => {
  it("accepts a valid signed message and returns the checksummed address", async () => {
    const kv = new MemoryKvStore();
    const { message, signature } = await signedMessage(kv);
    expect(await verifySiwe({ kv, message, signature, expected, verifySignature })).toEqual({ ok: true, address: account.address });
  });

  it("rejects a signature from a different key", async () => {
    const kv = new MemoryKvStore();
    const { message, signature } = await signedMessage(kv, {}, other);
    expect(await verifySiwe({ kv, message, signature, expected, verifySignature })).toEqual({ ok: false, reason: "invalid_signature" });
  });

  it("prevents nonce replay (single use)", async () => {
    const kv = new MemoryKvStore();
    const { message, signature } = await signedMessage(kv);
    expect((await verifySiwe({ kv, message, signature, expected, verifySignature })).ok).toBe(true);
    expect(await verifySiwe({ kv, message, signature, expected, verifySignature })).toEqual({ ok: false, reason: "nonce_invalid" });
  });

  it("rejects unknown / expired nonces", async () => {
    const kv = new MemoryKvStore();
    const now = new Date();
    const message = createSiweMessage({
      domain: expected.domain,
      uri: expected.origin,
      address: account.address,
      chainId: 43113,
      nonce: "notissuedbyserver1",
      version: "1",
      issuedAt: now,
      expirationTime: new Date(now.getTime() + 60_000),
    });
    const signature = await account.signMessage({ message });
    expect(await verifySiwe({ kv, message, signature, expected, verifySignature })).toEqual({ ok: false, reason: "nonce_invalid" });
  });

  it("rejects expired challenges", async () => {
    const kv = new MemoryKvStore();
    const past = new Date(Date.now() - 20 * 60_000);
    const { message, signature } = await signedMessage(kv, { issuedAt: past, expirationTime: new Date(past.getTime() + 5 * 60_000) });
    expect(await verifySiwe({ kv, message, signature, expected, verifySignature })).toEqual({ ok: false, reason: "expired" });
  });

  it("rejects overly long-lived challenges", async () => {
    const kv = new MemoryKvStore();
    const now = new Date();
    const { message, signature } = await signedMessage(kv, { issuedAt: now, expirationTime: new Date(now.getTime() + 60 * 60_000) });
    expect(await verifySiwe({ kv, message, signature, expected, verifySignature })).toEqual({ ok: false, reason: "bad_timestamps" });
  });

  it("rejects wrong domain, URI origin and chain", async () => {
    const kv = new MemoryKvStore();
    const wrongDomain = await signedMessage(kv, { domain: "evil.test" });
    expect((await verifySiwe({ kv, ...wrongDomain, expected, verifySignature })).ok).toBe(false);
    const wrongUri = await signedMessage(kv, { uri: "https://evil.test/login" });
    expect(await verifySiwe({ kv, ...wrongUri, expected, verifySignature })).toEqual({ ok: false, reason: "uri_mismatch" });
    const wrongChain = await signedMessage(kv, { chainId: 43114 });
    expect(await verifySiwe({ kv, ...wrongChain, expected, verifySignature })).toEqual({ ok: false, reason: "chain_mismatch" });
  });

  it("rejects malformed input", async () => {
    const kv = new MemoryKvStore();
    expect(await verifySiwe({ kv, message: "hello", signature: "0x00", expected, verifySignature })).toEqual({ ok: false, reason: "malformed" });
    expect(await verifySiwe({ kv, message: "x", signature: "not-hex", expected, verifySignature })).toEqual({ ok: false, reason: "malformed" });
  });
});

describe("sessions", () => {
  it("creates and reads a session", async () => {
    const kv = new MemoryKvStore();
    const { token } = await createSession({ kv, secret: SECRET, address: account.address, chainId: 43113 });
    expect((await readSession({ kv, secret: SECRET, token }))?.address).toBe(account.address);
  });

  it("rejects tampered tokens and wrong secrets", async () => {
    const kv = new MemoryKvStore();
    const { token } = await createSession({ kv, secret: SECRET, address: account.address, chainId: 43113 });
    const [h, p, s] = token.split(".");
    const forgedPayload = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, "base64url").toString()), sub: other.address })).toString("base64url");
    expect(await readSession({ kv, secret: SECRET, token: `${h}.${forgedPayload}.${s}` })).toBeNull();
    expect(await readSession({ kv, secret: SECRET.replace("1", "2"), token })).toBeNull();
    expect(await readSession({ kv, secret: SECRET, token: undefined })).toBeNull();
  });

  it("revoked sessions are rejected (sign-out / account switch)", async () => {
    const kv = new MemoryKvStore();
    const { token, session } = await createSession({ kv, secret: SECRET, address: account.address, chainId: 43113 });
    await revokeSession(kv, session.jti);
    expect(await readSession({ kv, secret: SECRET, token })).toBeNull();
  });

  it("expired sessions are rejected", async () => {
    let now = Date.now();
    const kv = new MemoryKvStore(() => now);
    const { token } = await createSession({ kv, secret: SECRET, address: account.address, chainId: 43113, now });
    now += (SESSION_TTL_SECONDS + 60) * 1000;
    expect(await readSession({ kv, secret: SECRET, token, now })).toBeNull();
  });

  it("refuses weak secrets", async () => {
    await expect(createSession({ kv: new MemoryKvStore(), secret: "short", address: account.address, chainId: 43113 })).rejects.toThrow();
  });
});
