import { ethers, network } from "hardhat";

/**
 * READ-ONLY post-deployment validation of PostRegistry on Avalanche Fuji.
 * Needs no keys.
 *
 *   POST_REGISTRY_ADDRESS=0x... SOCIAL_REGISTRY_ADDRESS=0x... [DEPLOY_TX=0x...] npm run check-posts
 *
 * Checks: chain id, bytecode, constants, that `socialRegistry()` equals the
 * expected deployed SocialRegistry (which must itself have bytecode), the
 * URI validator, and (optionally) the deployment receipt + block number.
 */
async function main() {
  const postAddress = process.env.POST_REGISTRY_ADDRESS;
  const socialAddress = process.env.SOCIAL_REGISTRY_ADDRESS;
  if (!postAddress || !ethers.isAddress(postAddress)) {
    throw new Error("Set POST_REGISTRY_ADDRESS to the deployed PostRegistry address.");
  }
  if (!socialAddress || !ethers.isAddress(socialAddress)) {
    throw new Error("Set SOCIAL_REGISTRY_ADDRESS to the deployed SocialRegistry address.");
  }

  const { chainId } = await ethers.provider.getNetwork();
  console.log(`Network: ${network.name} (chain ${chainId})`);
  if (chainId !== BigInt(43113)) throw new Error("Not connected to Avalanche Fuji (43113).");

  const code = await ethers.provider.getCode(postAddress);
  if (code === "0x") throw new Error("No contract bytecode at POST_REGISTRY_ADDRESS.");
  console.log(`Bytecode: present (${(code.length - 2) / 2} bytes)`);
  if ((await ethers.provider.getCode(socialAddress)) === "0x") {
    throw new Error("No contract bytecode at SOCIAL_REGISTRY_ADDRESS.");
  }

  const posts = await ethers.getContractAt("PostRegistry", postAddress);
  const [linked, firstId, maxUri, maxPage, count, validSample, invalidSample, zeroExists] = await Promise.all([
    posts.socialRegistry(),
    posts.FIRST_POST_ID(),
    posts.MAX_METADATA_URI_LENGTH(),
    posts.MAX_PAGE_SIZE(),
    posts.getPostCount(),
    posts.isValidMetadataURI("ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi"),
    posts.isValidMetadataURI(""),
    posts.postExists(0),
  ]);
  console.log({
    socialRegistry: linked,
    FIRST_POST_ID: Number(firstId),
    MAX_METADATA_URI_LENGTH: Number(maxUri),
    MAX_PAGE_SIZE: Number(maxPage),
    postCount: Number(count),
    'isValidMetadataURI("ipfs://bafy…")': validSample,
    'isValidMetadataURI("")': invalidSample,
    "postExists(0)": zeroExists,
  });

  const linkedOk = linked.toLowerCase() === socialAddress.toLowerCase();
  console.log(`Linked to the expected SocialRegistry: ${linkedOk ? "YES" : "NO"}`);
  const ok =
    linkedOk &&
    firstId === BigInt(1) &&
    maxUri === BigInt(256) &&
    maxPage === BigInt(50) &&
    validSample &&
    !invalidSample &&
    !zeroExists;
  console.log(`PostRegistry matches expected interface/rules: ${ok ? "YES" : "NO"}`);

  if (process.env.DEPLOY_TX) {
    const receipt = await ethers.provider.getTransactionReceipt(process.env.DEPLOY_TX);
    if (!receipt) throw new Error("Deployment transaction receipt not found.");
    console.log({
      status: receipt.status === 1 ? "success" : "failed",
      blockNumber: receipt.blockNumber,
      contractAddress: receipt.contractAddress,
      deployer: receipt.from,
    });
    if (receipt.contractAddress?.toLowerCase() !== postAddress.toLowerCase()) {
      console.warn("WARNING: receipt.contractAddress does not match POST_REGISTRY_ADDRESS.");
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
