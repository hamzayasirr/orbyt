import "server-only";
import { createPublicClient, defineChain, http } from "viem";
import { ACTIVE_CHAIN } from "@/config/chains";
import { SOCIAL_REGISTRY } from "@/config/registry";

/** Fuji defined from the central chain config (avoids pulling the whole viem/chains barrel into server bundles). */
const fuji = defineChain({
  id: ACTIVE_CHAIN.id,
  name: ACTIVE_CHAIN.name,
  nativeCurrency: ACTIVE_CHAIN.nativeCurrency,
  rpcUrls: { default: { http: [...ACTIVE_CHAIN.rpcUrls.default.http] } },
  blockExplorers: { default: ACTIVE_CHAIN.blockExplorers.default },
  testnet: true,
});

/** Read-only Fuji client for server-side checks (signature verification, profile ownership). */
export const serverPublicClient = createPublicClient({
  chain: fuji,
  transport: http(ACTIVE_CHAIN.rpcUrls.default.http[0], { timeout: 10_000, retryCount: 1 }),
});

/** True if `address` owns a SocialRegistry profile. Throws if the registry is unavailable. */
export async function hasRegisteredProfile(address: `0x${string}`): Promise<boolean> {
  if (!SOCIAL_REGISTRY.address) throw new Error("Registry not configured");
  return serverPublicClient.readContract({
    address: SOCIAL_REGISTRY.address,
    abi: SOCIAL_REGISTRY.abi,
    functionName: "hasProfile",
    args: [address],
  });
}

/** EOA signatures via ecrecover; ERC-1271/6492 smart-account signatures via RPC. */
export async function verifyWalletSignature(args: {
  address: `0x${string}`;
  message: string;
  signature: `0x${string}`;
}): Promise<boolean> {
  return serverPublicClient.verifyMessage(args);
}
