import { ethers, network } from "hardhat";

/**
 * READ-ONLY post-deployment validation of SocialRegistry on Avalanche Fuji.
 * Needs no keys.
 *
 *   REGISTRY_ADDRESS=0x... [DEPLOY_TX=0x...] npm run check-registry
 *
 * Checks: chain id, bytecode, expected read functions/constants, and
 * (optionally) the deployment receipt + block number.
 */
async function main() {
  const registryAddress = process.env.REGISTRY_ADDRESS;
  if (!registryAddress || !ethers.isAddress(registryAddress)) {
    throw new Error("Set REGISTRY_ADDRESS to the deployed SocialRegistry address.");
  }

  const { chainId } = await ethers.provider.getNetwork();
  console.log(`Network: ${network.name} (chain ${chainId})`);
  if (chainId !== BigInt(43113)) throw new Error("Not connected to Avalanche Fuji (43113).");

  const code = await ethers.provider.getCode(registryAddress);
  if (code === "0x") throw new Error("No contract bytecode at REGISTRY_ADDRESS.");
  console.log(`Bytecode: present (${(code.length - 2) / 2} bytes)`);

  const registry = await ethers.getContractAt("SocialRegistry", registryAddress);
  const [minLen, maxLen, maxUri, validSample, invalidSample, emptyLookup] = await Promise.all([
    registry.MIN_USERNAME_LENGTH(),
    registry.MAX_USERNAME_LENGTH(),
    registry.MAX_METADATA_URI_LENGTH(),
    registry.isValidUsername("orbyt_user"),
    registry.isValidUsername("Not Valid"),
    registry.getProfile(ethers.ZeroAddress),
  ]);
  console.log({
    MIN_USERNAME_LENGTH: Number(minLen),
    MAX_USERNAME_LENGTH: Number(maxLen),
    MAX_METADATA_URI_LENGTH: Number(maxUri),
    'isValidUsername("orbyt_user")': validSample,
    'isValidUsername("Not Valid")': invalidSample,
    "getProfile(0x0).exists": emptyLookup.exists,
  });

  const ok =
    minLen === BigInt(3) && maxLen === BigInt(24) && maxUri === BigInt(256) && validSample && !invalidSample;
  console.log(`Registry matches expected interface/rules: ${ok ? "YES" : "NO"}`);

  if (process.env.DEPLOY_TX) {
    const receipt = await ethers.provider.getTransactionReceipt(process.env.DEPLOY_TX);
    if (!receipt) throw new Error("Deployment transaction receipt not found.");
    console.log({
      status: receipt.status === 1 ? "success" : "failed",
      blockNumber: receipt.blockNumber,
      contractAddress: receipt.contractAddress,
      deployer: receipt.from,
    });
    if (receipt.contractAddress?.toLowerCase() !== registryAddress.toLowerCase()) {
      console.warn("WARNING: receipt.contractAddress does not match REGISTRY_ADDRESS.");
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
