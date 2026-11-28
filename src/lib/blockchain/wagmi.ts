import { avalancheFuji } from "viem/chains";
import { cookieStorage, createConfig, createStorage, http, injected } from "wagmi";
import { ACTIVE_CHAIN } from "@/config/chains";

/**
 * viem's official Avalanche Fuji definition. The transport below uses the
 * centrally configured RPC (optionally overridden via NEXT_PUBLIC_AVALANCHE_FUJI_RPC_URL).
 */
export const fujiChain = avalancheFuji;

const fujiRpcUrl = ACTIVE_CHAIN.rpcUrls.default.http[0];

/**
 * Single wagmi config instance (module scope => created once per bundle).
 *
 * - EIP-6963 multi-injected provider discovery is enabled, so Core, MetaMask
 *   and other browser wallets each appear as their own connector (no
 *   window.ethereum conflicts).
 * - A generic `injected()` connector is kept as a fallback for legacy wallets
 *   that do not announce via EIP-6963. The UI only shows it when no EIP-6963
 *   wallet was discovered.
 * - `ssr: true` + cookie storage: connection preferences persist in a cookie
 *   and are restored client-side after hydration (no hydration mismatch).
 *   This is NOT an authenticated session.
 */
export const wagmiConfig = createConfig({
  chains: [fujiChain],
  connectors: [injected({ shimDisconnect: true })],
  multiInjectedProviderDiscovery: true,
  ssr: true,
  storage: createStorage({ storage: cookieStorage, key: "orbyt.wagmi" }),
  transports: {
    [fujiChain.id]: http(fujiRpcUrl, { batch: true }),
  },
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
