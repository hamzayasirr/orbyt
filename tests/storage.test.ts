import { describe, expect, it } from "vitest";
import { buildGatewayUrl, fetchIpfsJson, IpfsFetchError, resolveIpfsGatewayUrls } from "@/lib/storage/gateway";
import { isValidCid, parseCid, parseIpfsUri, toIpfsUri } from "@/lib/storage/ipfs";

// Real CIDs (CIDv1 base32 and CIDv0 base58btc).
const CID_V1 = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const CID_V0 = "QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG";
const BASES = ["https://gateway.example/ipfs", "https://backup.example/ipfs"];

describe("CID + ipfs:// parsing", () => {
  it("accepts CIDv1 and CIDv0", () => {
    expect(isValidCid(CID_V1)).toBe(true);
    expect(isValidCid(CID_V0)).toBe(true);
    expect(parseIpfsUri(`ipfs://${CID_V1}`)?.cid).toBe(CID_V1);
    expect(parseIpfsUri(`ipfs://${CID_V0}`)?.uri).toBe(`ipfs://${CID_V0}`);
  });

  it("rejects invalid CIDs and non-ipfs URIs", () => {
    expect(parseCid("bafy-not-a-cid")).toBeNull();
    expect(parseCid("Qm123")).toBeNull();
    expect(parseIpfsUri("ipfs://hello")).toBeNull();
    expect(parseIpfsUri(`https://gateway.pinata.cloud/ipfs/${CID_V1}`)).toBeNull();
    expect(parseIpfsUri(`IPFS://${CID_V1}`)).toBeNull();
    expect(parseIpfsUri(42)).toBeNull();
    expect(parseIpfsUri(`ipfs://${CID_V1}/` + "a".repeat(300))).toBeNull();
  });

  it("rejects path traversal / unsafe path characters", () => {
    expect(parseIpfsUri(`ipfs://${CID_V1}/../secret`)).toBeNull();
    expect(parseIpfsUri(`ipfs://${CID_V1}/a?x=1`)).toBeNull();
    expect(parseIpfsUri(`ipfs://${CID_V1}/img/avatar.webp`)?.path).toBe("img/avatar.webp");
  });

  it("builds canonical URIs", () => {
    expect(toIpfsUri(CID_V1)).toBe(`ipfs://${CID_V1}`);
    expect(() => toIpfsUri("nope")).toThrow();
  });
});

describe("gateway resolution", () => {
  it("builds URLs only on approved gateway bases", () => {
    const ref = parseIpfsUri(`ipfs://${CID_V1}`)!;
    expect(buildGatewayUrl(ref, 0, BASES)).toBe(`https://gateway.example/ipfs/${CID_V1}`);
    expect(resolveIpfsGatewayUrls(`ipfs://${CID_V1}`, BASES)).toEqual([
      `https://gateway.example/ipfs/${CID_V1}`,
      `https://backup.example/ipfs/${CID_V1}`,
    ]);
  });

  it("returns no URLs for invalid references (no arbitrary fetches)", () => {
    expect(resolveIpfsGatewayUrls("https://evil.example/x.json", BASES)).toEqual([]);
    expect(resolveIpfsGatewayUrls(undefined, BASES)).toEqual([]);
  });
});

function response(body: string, init: { status?: number; url?: string; headers?: Record<string, string> } = {}) {
  const res = new Response(body, { status: init.status ?? 200, headers: init.headers });
  if (init.url) Object.defineProperty(res, "url", { value: init.url });
  return res;
}

describe("fetchIpfsJson", () => {
  const uri = `ipfs://${CID_V1}`;

  it("returns parsed JSON from the first working gateway", async () => {
    const calls: string[] = [];
    const fetchImpl = (async (url: string) => {
      calls.push(url);
      if (url.startsWith(BASES[0])) return response("", { status: 504 });
      return response(JSON.stringify({ ok: true }), { url });
    }) as unknown as typeof fetch;
    await expect(fetchIpfsJson(uri, { fetchImpl, bases: BASES })).resolves.toEqual({ ok: true });
    expect(calls).toHaveLength(2);
  });

  it("times out and reports a timeout when every gateway hangs", async () => {
    const fetchImpl = ((_url: string, init?: RequestInit) =>
      new Promise((_, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      })) as unknown as typeof fetch;
    const error = await fetchIpfsJson(uri, { fetchImpl, bases: BASES, timeoutMs: 30 }).catch((e) => e);
    expect(error).toBeInstanceOf(IpfsFetchError);
    expect((error as IpfsFetchError).kind).toBe("timeout");
  });

  it("rejects malformed JSON and oversized documents", async () => {
    const bad = (async (url: string) => response("{not json", { url })) as unknown as typeof fetch;
    await expect(fetchIpfsJson(uri, { fetchImpl: bad, bases: BASES })).rejects.toMatchObject({ kind: "malformed" });

    const huge = (async (url: string) => response("x".repeat(20_000), { url })) as unknown as typeof fetch;
    await expect(fetchIpfsJson(uri, { fetchImpl: huge, bases: BASES, maxBytes: 1000 })).rejects.toMatchObject({ kind: "too_large" });
  });

  it("refuses responses redirected to another origin", async () => {
    const redirected = (async () => response(JSON.stringify({ evil: true }), { url: "https://evil.example/x" })) as unknown as typeof fetch;
    await expect(fetchIpfsJson(uri, { fetchImpl: redirected, bases: BASES })).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("fails fast on an invalid reference without fetching", async () => {
    let called = false;
    const fetchImpl = (async () => {
      called = true;
      return response("{}");
    }) as unknown as typeof fetch;
    await expect(fetchIpfsJson("https://evil.example/a.json", { fetchImpl, bases: BASES })).rejects.toMatchObject({ kind: "invalid_uri" });
    expect(called).toBe(false);
  });
});
