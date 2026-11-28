import { ethers, network } from "hardhat";

/**
 * READ-ONLY post-deployment validation on Avalanche Fuji. Needs no keys.
 *
 *   TOKEN_ADDRESS=0x... [DEPLOY_TX=0x...] [TREASURY=0x...] npm run check-deployment
 *
 * Checks: chain id, bytecode at address, name/symbol/decimals/totalSupply,
 * treasury balance, and (optionally) the deployment receipt + block number.
 */
async function main() {
  const tokenAddress = process.env.TOKEN_ADDRESS;
  if (!tokenAddress || !ethers.isAddress(tokenAddress)) {
    throw new Error("Set TOKEN_ADDRESS to the deployed ORBYTToken address.");
  }

  const { chainId } = await ethers.provider.getNetwork();
  console.log(`Network: ${network.name} (chain ${chainId})`);
  if (chainId !== BigInt(43113)) throw new Error("Not connected to Avalanche Fuji (43113).");

  const code = await ethers.provider.getCode(tokenAddress);
  if (code === "0x") throw new Error("No contract bytecode at TOKEN_ADDRESS.");
  console.log(`Bytecode: present (${(code.length - 2) / 2} bytes)`);

  const token = await ethers.getContractAt("ORBYTToken", tokenAddress);
  const [name, symbol, decimals, totalSupply, treasury] = await Promise.all([
    token.name(),
    token.symbol(),
    token.decimals(),
    token.totalSupply(),
    token.treasury(),
  ]);
  console.log({ name, symbol, decimals: Number(decimals), totalSupply: ethers.formatUnits(totalSupply, decimals), treasury });

  const expectedSupply = ethers.parseUnits("10000000", 18);
  const ok = name === "ORBYT" && symbol === "ORBT" && decimals === BigInt(18) && totalSupply === expectedSupply;
  console.log(`Metadata matches spec: ${ok ? "YES" : "NO"}`);

  const treasuryToCheck = process.env.TREASURY ?? treasury;
  const balance = await token.balanceOf(treasuryToCheck);
  console.log(`Treasury ${treasuryToCheck} balance: ${ethers.formatUnits(balance, 18)} ORBT`);

  if (process.env.DEPLOY_TX) {
    const receipt = await ethers.provider.getTransactionReceipt(process.env.DEPLOY_TX);
    if (!receipt) throw new Error("Deployment transaction receipt not found.");
    console.log({
      status: receipt.status === 1 ? "success" : "failed",
      blockNumber: receipt.blockNumber,
      contractAddress: receipt.contractAddress,
      deployer: receipt.from,
    });
    if (receipt.contractAddress?.toLowerCase() !== tokenAddress.toLowerCase()) {
      console.warn("WARNING: receipt.contractAddress does not match TOKEN_ADDRESS.");
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
