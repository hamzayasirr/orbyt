import type { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";

/**
 * ORBYT contracts toolchain.
 * - solc 0.8.24 (pinned), optimizer 200 runs.
 * - evmVersion "shanghai": conservative target supported by Avalanche C-Chain
 *   since the Durango upgrade (PUSH0). Do not rely on the compiler default.
 * - No private keys are configured here. Fuji is used for READ-ONLY checks
 *   (scripts/check-deployment.ts) and explorer verification; deployment is
 *   done through a browser wallet (see ../docs/DEPLOYMENT.md).
 */
const FUJI_RPC_URL =
  process.env.FUJI_RPC_URL ?? "https://api.avax-test.network/ext/bc/C/rpc";

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: "shanghai",
    },
  },
  networks: {
    hardhat: { chainId: 31337 },
    fuji: {
      url: FUJI_RPC_URL,
      chainId: 43113,
      accounts: [],
    },
  },
  etherscan: {
    // Routescan (Snowtrace) exposes an Etherscan-compatible API for Fuji.
    // No API key is required; any non-empty placeholder string works.
    apiKey: { fuji: "verifyContract" },
    customChains: [
      {
        network: "fuji",
        chainId: 43113,
        urls: {
          apiURL: "https://api.routescan.io/v2/network/testnet/evm/43113/etherscan",
          browserURL: "https://testnet.snowtrace.io",
        },
      },
    ],
  },
  sourcify: { enabled: true },
};

export default config;
