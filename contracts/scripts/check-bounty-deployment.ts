import { ethers, network } from "hardhat";

/**
 * READ-ONLY validation of BountyEscrow on Avalanche Fuji. Needs no keys.
 *
 *   BOUNTY_ESCROW_ADDRESS=0x... TOKEN_ADDRESS=0x... SOCIAL_REGISTRY_ADDRESS=0x... [DEPLOY_TX=0x...] npm run check-bounties
 *
 * Checks: chain id, bytecode, linked ORBT token + SocialRegistry (both must
 * have bytecode and behave as expected), constants and the receipt.
 */
async function main() {
  const escrowAddress = process.env.BOUNTY_ESCROW_ADDRESS;
  const tokenAddress = process.env.TOKEN_ADDRESS;
  const socialAddress = process.env.SOCIAL_REGISTRY_ADDRESS;
  for (const [name, value] of [
    ["BOUNTY_ESCROW_ADDRESS", escrowAddress],
    ["TOKEN_ADDRESS", tokenAddress],
    ["SOCIAL_REGISTRY_ADDRESS", socialAddress],
  ] as const) {
    if (!value || !ethers.isAddress(value)) throw new Error(`Set ${name} to a deployed contract address.`);
  }

  const { chainId } = await ethers.provider.getNetwork();
  console.log(`Network: ${network.name} (chain ${chainId})`);
  if (chainId !== BigInt(43113)) throw new Error("Not connected to Avalanche Fuji (43113).");

  for (const [name, value] of [
    ["BountyEscrow", escrowAddress!],
    ["ORBYTToken", tokenAddress!],
    ["SocialRegistry", socialAddress!],
  ] as const) {
    if ((await ethers.provider.getCode(value)) === "0x") throw new Error(`No ${name} bytecode at ${value}.`);
  }

  const escrow = await ethers.getContractAt("BountyEscrow", escrowAddress!);
  const token = await ethers.getContractAt("ORBYTToken", tokenAddress!);
  const social = await ethers.getContractAt("SocialRegistry", socialAddress!);
  const [linkedToken, linkedSocial, review, maxPage, count, escrowed, symbol, decimals, minUsername, escrowBalance] = await Promise.all([
    escrow.rewardToken(),
    escrow.socialRegistry(),
    escrow.REVIEW_PERIOD(),
    escrow.MAX_PAGE_SIZE(),
    escrow.getBountyCount(),
    escrow.totalEscrowed(),
    token.symbol(),
    token.decimals(),
    social.MIN_USERNAME_LENGTH(),
    token.balanceOf(escrowAddress!),
  ]);
  console.log({
    rewardToken: linkedToken,
    socialRegistry: linkedSocial,
    REVIEW_PERIOD_hours: Number(review) / 3600,
    MAX_PAGE_SIZE: Number(maxPage),
    bountyCount: Number(count),
    totalEscrowed: ethers.formatUnits(escrowed, 18),
    escrowOrbtBalance: ethers.formatUnits(escrowBalance, 18),
    tokenSymbol: symbol,
    tokenDecimals: Number(decimals),
    registryMinUsername: Number(minUsername),
  });

  const tokenOk = linkedToken.toLowerCase() === tokenAddress!.toLowerCase() && symbol === "ORBT" && decimals === BigInt(18);
  const socialOk = linkedSocial.toLowerCase() === socialAddress!.toLowerCase() && minUsername === BigInt(3);
  console.log(`Linked to the expected ORBT token: ${tokenOk ? "YES" : "NO"}`);
  console.log(`Linked to the expected SocialRegistry: ${socialOk ? "YES" : "NO"}`);
  console.log(`BountyEscrow matches expected rules: ${tokenOk && socialOk && review === BigInt(172800) && maxPage === BigInt(50) ? "YES" : "NO"}`);

  if (process.env.DEPLOY_TX) {
    const receipt = await ethers.provider.getTransactionReceipt(process.env.DEPLOY_TX);
    if (!receipt) throw new Error("Deployment transaction receipt not found.");
    console.log({
      status: receipt.status === 1 ? "success" : "failed",
      blockNumber: receipt.blockNumber,
      contractAddress: receipt.contractAddress,
      deployer: receipt.from,
    });
    if (receipt.contractAddress?.toLowerCase() !== escrowAddress!.toLowerCase()) {
      console.warn("WARNING: receipt.contractAddress does not match BOUNTY_ESCROW_ADDRESS.");
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
