import { AVALANCHE_FUJI_CHAIN } from "@/config/chains";
import { parseAddressEnv, parseBlockEnv, parseHashEnv } from "@/config/env";
import { ORBYT_TOKEN_COMPILER, orbytTokenAbi } from "@/lib/blockchain/abi/orbytToken";

export type { HexAddress, HexHash } from "@/config/env";

/**
 * Single source of truth for the ORBYT ERC-20 (ORBT) on Avalanche Fuji.
 * Address / deployment info come from public NEXT_PUBLIC_* env vars (public
 * on-chain data, not secrets). `address` is null until configured, in which
 * case all token reads/writes are disabled — no placeholder address is read.
 */
export const ORBYT_TOKEN = {
  contractName: "ORBYTToken",
  name: "ORBYT",
  symbol: "ORBT",
  decimals: 18,
  /** 10,000,000 ORBT in base units (fixed supply). */
  initialSupply: BigInt("10000000000000000000000000"),
  // Literal type required by the typed wagmi config (Fuji only).
  chainId: AVALANCHE_FUJI_CHAIN.id as 43113,
  networkName: AVALANCHE_FUJI_CHAIN.name,
  address: parseAddressEnv(process.env.NEXT_PUBLIC_ORBYT_TOKEN_ADDRESS),
  deployTxHash: parseHashEnv(process.env.NEXT_PUBLIC_ORBYT_TOKEN_DEPLOY_TX),
  deployBlock: parseBlockEnv(process.env.NEXT_PUBLIC_ORBYT_TOKEN_DEPLOY_BLOCK),
  abi: orbytTokenAbi,
  compiler: ORBYT_TOKEN_COMPILER,
  testnetNotice: "Testnet token · no real monetary value",
} as const;
