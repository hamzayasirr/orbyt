export interface ChainCurrency {
  readonly name: string;
  readonly symbol: string;
  readonly decimals: number;
}

export interface AvalancheNetworkConfig {
  readonly id: number;
  readonly hexChainId: `0x${string}`;
  readonly name: string;
  readonly shortName: string;
  readonly networkKey: "avalanche-fuji";
  readonly testnet: true;
  readonly nativeCurrency: ChainCurrency;
  readonly rpcUrls: {
    readonly default: { readonly http: readonly string[] };
    readonly public: { readonly http: readonly string[] };
  };
  readonly blockExplorers: {
    readonly default: {
      readonly name: string;
      readonly url: string;
    };
  };
  readonly faucetUrl: string;
  readonly docsUrl: string;
}

const DEFAULT_FUJI_RPC = "https://api.avax-test.network/ext/bc/C/rpc";
const DEFAULT_FUJI_EXPLORER = "https://explorer-test.avax.network/c-chain";

const configuredRpcUrl =
  process.env.NEXT_PUBLIC_AVALANCHE_FUJI_RPC_URL?.trim() || DEFAULT_FUJI_RPC;

/**
 * Centralized Avalanche Fuji C-Chain configuration.
 * Structured to align directly with wagmi / viem Chain definitions in Phase 1.
 */
export const AVALANCHE_FUJI_CHAIN: AvalancheNetworkConfig = {
  id: 43113,
  hexChainId: "0xa869",
  name: "Avalanche Fuji C-Chain",
  shortName: "Fuji Testnet",
  networkKey: "avalanche-fuji",
  testnet: true,
  nativeCurrency: {
    name: "Avalanche",
    symbol: "AVAX",
    decimals: 18,
  },
  rpcUrls: {
    default: { http: [configuredRpcUrl] },
    public: { http: [DEFAULT_FUJI_RPC] },
  },
  blockExplorers: {
    default: {
      name: "Avalanche Fuji Explorer",
      url: DEFAULT_FUJI_EXPLORER,
    },
  },
  faucetUrl: "https://build.avax.network/console/primary-network/faucet",
  docsUrl: "https://build.avax.network/docs",
} as const;

export const SUPPORTED_CHAINS = [AVALANCHE_FUJI_CHAIN] as const;

export const ACTIVE_CHAIN = AVALANCHE_FUJI_CHAIN;

export function getExplorerAddressUrl(address: string): string {
  return `${ACTIVE_CHAIN.blockExplorers.default.url}/address/${address}`;
}

export function getExplorerTxUrl(txHash: string): string {
  return `${ACTIVE_CHAIN.blockExplorers.default.url}/tx/${txHash}`;
}

export function getExplorerTokenUrl(tokenAddress: string): string {
  return `${ACTIVE_CHAIN.blockExplorers.default.url}/token/${tokenAddress}`;
}
