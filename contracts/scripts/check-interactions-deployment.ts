import { ethers, network } from "hardhat";

/**
 * READ-ONLY validation of SocialInteractions on Avalanche Fuji. Needs no keys.
 *
 *   INTERACTIONS_ADDRESS=0x... SOCIAL_REGISTRY_ADDRESS=0x... POST_REGISTRY_ADDRESS=0x... BOUNTY_ESCROW_ADDRESS=0x... [DEPLOY_TX=0x...]
 *   npm run check-interactions
 */
async function main() {
  const env = {
    INTERACTIONS_ADDRESS: process.env.INTERACTIONS_ADDRESS,
    SOCIAL_REGISTRY_ADDRESS: process.env.SOCIAL_REGISTRY_ADDRESS,
    POST_REGISTRY_ADDRESS: process.env.POST_REGISTRY_ADDRESS,
    BOUNTY_ESCROW_ADDRESS: process.env.BOUNTY_ESCROW_ADDRESS,
  };
  for (const [name, value] of Object.entries(env)) {
    if (!value || !ethers.isAddress(value)) throw new Error(`Set ${name} to a deployed contract address.`);
  }
  const { chainId } = await ethers.provider.getNetwork();
  console.log(`Network: ${network.name} (chain ${chainId})`);
  if (chainId !== BigInt(43113)) throw new Error("Not connected to Avalanche Fuji (43113).");
  for (const [name, value] of Object.entries(env)) {
    if ((await ethers.provider.getCode(value!)) === "0x") throw new Error(`No bytecode at ${name}.`);
  }

  const ix = await ethers.getContractAt("SocialInteractions", env.INTERACTIONS_ADDRESS!);
  const [social, posts, escrow, maxPage, comments, sample] = await Promise.all([
    ix.socialRegistry(),
    ix.postRegistry(),
    ix.bountyEscrow(),
    ix.MAX_PAGE_SIZE(),
    ix.getTotalCommentCount(),
    ix.getEngagement(0, 1, ethers.ZeroAddress),
  ]);
  console.log({ socialRegistry: social, postRegistry: posts, bountyEscrow: escrow, MAX_PAGE_SIZE: Number(maxPage), totalComments: Number(comments), "post#1 engagement": sample.map(String) });
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const ok = same(social, env.SOCIAL_REGISTRY_ADDRESS!) && same(posts, env.POST_REGISTRY_ADDRESS!) && same(escrow, env.BOUNTY_ESCROW_ADDRESS!);
  console.log(`Linked to the expected SocialRegistry, PostRegistry and BountyEscrow: ${ok ? "YES" : "NO"}`);

  if (process.env.DEPLOY_TX) {
    const receipt = await ethers.provider.getTransactionReceipt(process.env.DEPLOY_TX);
    if (!receipt) throw new Error("Deployment transaction receipt not found.");
    console.log({ status: receipt.status === 1 ? "success" : "failed", blockNumber: receipt.blockNumber, contractAddress: receipt.contractAddress, deployer: receipt.from });
    if (receipt.contractAddress?.toLowerCase() !== env.INTERACTIONS_ADDRESS!.toLowerCase()) console.warn("WARNING: receipt.contractAddress does not match INTERACTIONS_ADDRESS.");
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
