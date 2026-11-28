import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";

const URI = "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const C_URI = "ipfs://QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG";
const POST = 0;
const BOUNTY = 1;
const COMMENT = 2;

describe("SocialInteractions", () => {
  async function deployFixture() {
    const [alice, bob, carol, stranger] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("ORBYTToken");
    const token = await Token.deploy(alice.address);
    const Social = await ethers.getContractFactory("SocialRegistry");
    const social = await Social.deploy();
    for (const [s, name] of [[alice, "alice"], [bob, "bob"], [carol, "carol"]] as const) await social.connect(s).registerProfile(name, "");
    const posts = await (await ethers.getContractFactory("PostRegistry")).deploy(await social.getAddress());
    const escrow = await (await ethers.getContractFactory("BountyEscrow")).deploy(await token.getAddress(), await social.getAddress());
    const Interactions = await ethers.getContractFactory("SocialInteractions");
    const ix = await Interactions.deploy(await social.getAddress(), await posts.getAddress(), await escrow.getAddress());

    // post #1 by alice, bounty #1 by alice
    await posts.connect(alice).createPost(URI);
    await token.connect(alice).approve(await escrow.getAddress(), 10n);
    await escrow.connect(alice).createBounty(URI, 10n, (await time.latest()) + 86_400);
    return { token, social, posts, escrow, ix, alice, bob, carol, stranger };
  }

  describe("deployment", () => {
    it("links the dependencies and rejects invalid ones", async () => {
      const { social, posts, escrow, ix, token, alice } = await loadFixture(deployFixture);
      expect(await ix.socialRegistry()).to.equal(await social.getAddress());
      expect(await ix.postRegistry()).to.equal(await posts.getAddress());
      expect(await ix.bountyEscrow()).to.equal(await escrow.getAddress());
      const F = await ethers.getContractFactory("SocialInteractions");
      const [s, p, b] = [await social.getAddress(), await posts.getAddress(), await escrow.getAddress()];
      await expect(F.deploy(alice.address, p, b)).to.be.revertedWithCustomError(F, "InvalidDependency");
      await expect(F.deploy(s, await token.getAddress(), b)).to.be.revertedWithCustomError(F, "InvalidDependency");
      await expect(F.deploy(s, p, p)).to.be.revertedWithCustomError(F, "InvalidDependency");
    });
  });

  describe("likes", () => {
    it("likes and unlikes a post with events and accurate counts", async () => {
      const { ix, bob, carol } = await loadFixture(deployFixture);
      await expect(ix.connect(bob).likeContent(POST, 1)).to.emit(ix, "ContentLiked").withArgs(POST, 1n, bob.address, 1n);
      await ix.connect(carol).likeContent(POST, 1);
      expect(await ix.getLikeCount(POST, 1)).to.equal(2n);
      expect(await ix.hasLiked(POST, 1, bob.address)).to.equal(true);
      await expect(ix.connect(bob).unlikeContent(POST, 1)).to.emit(ix, "ContentUnliked").withArgs(POST, 1n, bob.address, 1n);
      expect(await ix.hasLiked(POST, 1, bob.address)).to.equal(false);
      await ix.connect(bob).likeContent(POST, 1); // relike
      const [likes, comments, liked] = await ix.getEngagement(POST, 1, bob.address);
      expect([likes, comments, liked]).to.deep.equal([2n, 0n, true]);
    });

    it("keeps post #1 and bounty #1 separate", async () => {
      const { ix, bob } = await loadFixture(deployFixture);
      await ix.connect(bob).likeContent(BOUNTY, 1);
      expect(await ix.getLikeCount(BOUNTY, 1)).to.equal(1n);
      expect(await ix.getLikeCount(POST, 1)).to.equal(0n);
      expect(await ix.hasLiked(POST, 1, bob.address)).to.equal(false);
    });

    it("rejects duplicates, invalid unlikes, unknown/hidden content and unregistered wallets", async () => {
      const { ix, posts, alice, bob, stranger } = await loadFixture(deployFixture);
      await ix.connect(bob).likeContent(POST, 1);
      await expect(ix.connect(bob).likeContent(POST, 1)).to.be.revertedWithCustomError(ix, "AlreadyLiked");
      await expect(ix.connect(alice).unlikeContent(POST, 1)).to.be.revertedWithCustomError(ix, "NotLiked");
      await expect(ix.connect(bob).likeContent(POST, 9)).to.be.revertedWithCustomError(ix, "InvalidContent");
      await expect(ix.connect(bob).likeContent(BOUNTY, 9)).to.be.revertedWithCustomError(ix, "InvalidContent");
      await expect(ix.connect(bob).likeContent(COMMENT, 1)).to.be.revertedWithCustomError(ix, "InvalidContent");
      await expect(ix.connect(stranger).likeContent(POST, 1)).to.be.revertedWithCustomError(ix, "ProfileRequired");
      await posts.connect(alice).hidePost(1);
      await expect(ix.connect(alice).likeContent(POST, 1)).to.be.revertedWithCustomError(ix, "InvalidContent");
      await ix.connect(bob).unlikeContent(POST, 1); // unliking a hidden post is still allowed
      expect(await ix.getLikeCount(POST, 1)).to.equal(0n);
    });

    it("allows likes and discussion on completed/refunded bounties", async () => {
      const { ix, escrow, alice, bob } = await loadFixture(deployFixture);
      await escrow.connect(bob).submitSolution(1, URI);
      await escrow.connect(alice).selectWinner(1, 1);
      await ix.connect(bob).likeContent(BOUNTY, 1);
      await expect(ix.connect(bob).createComment(BOUNTY, 1, C_URI, 0)).to.emit(ix, "CommentCreated");
    });
  });

  describe("comments and replies", () => {
    it("creates comments with on-chain author/time and replies into one-level threads", async () => {
      const { ix, alice, bob, carol } = await loadFixture(deployFixture);
      const tx = await ix.connect(bob).createComment(POST, 1, C_URI, 0); // #1
      const block = await ethers.provider.getBlock((await tx.wait())!.blockNumber);
      await expect(ix.connect(alice).createComment(POST, 1, C_URI, 1)).to.emit(ix, "CommentCreated").withArgs(2n, POST, 1n, alice.address, 1n, 1n, C_URI);
      await ix.connect(carol).createComment(POST, 1, C_URI, 2); // reply to reply → same thread, replyTo #2
      const c1 = await ix.getComment(1);
      expect([c1.author, c1.createdAt, c1.threadRootId, c1.replyCount, c1.totalReplies]).to.deep.equal([bob.address, BigInt(block!.timestamp), 0n, 2n, 2n]);
      const c3 = await ix.getComment(3);
      expect([c3.threadRootId, c3.replyToCommentId]).to.deep.equal([1n, 2n]);
      expect(await ix.getCommentCount(POST, 1)).to.equal(3n); // comments + replies
      expect(await ix.getReplyCount(1)).to.equal(2n);
      expect(await ix.getCommentCount(BOUNTY, 1)).to.equal(0n);
    });

    it("rejects invalid parents, cross-thread replies, bad URIs and unregistered authors", async () => {
      const { ix, posts, alice, bob, stranger } = await loadFixture(deployFixture);
      await posts.connect(alice).createPost(URI); // post #2
      await ix.connect(bob).createComment(POST, 1, C_URI, 0); // #1 on post 1
      await ix.connect(bob).createComment(BOUNTY, 1, C_URI, 0); // #2 on bounty 1
      await expect(ix.connect(alice).createComment(POST, 1, C_URI, 99)).to.be.revertedWithCustomError(ix, "InvalidParentComment");
      await expect(ix.connect(alice).createComment(POST, 2, C_URI, 1)).to.be.revertedWithCustomError(ix, "InvalidParentComment");
      await expect(ix.connect(alice).createComment(POST, 1, C_URI, 2)).to.be.revertedWithCustomError(ix, "InvalidParentComment");
      await expect(ix.connect(alice).createComment(POST, 1, "", 0)).to.be.revertedWithCustomError(ix, "InvalidMetadataURI");
      await expect(ix.connect(alice).createComment(POST, 1, "https://x.y/z", 0)).to.be.revertedWithCustomError(ix, "InvalidMetadataURI");
      await expect(ix.connect(alice).createComment(COMMENT, 1, C_URI, 0)).to.be.revertedWithCustomError(ix, "InvalidContent");
      await expect(ix.connect(alice).createComment(POST, 7, C_URI, 0)).to.be.revertedWithCustomError(ix, "InvalidContent");
      await expect(ix.connect(stranger).createComment(POST, 1, C_URI, 0)).to.be.revertedWithCustomError(ix, "ProfileRequired");
    });

    it("likes comments; hiding keeps replies, blocks new likes/replies and updates counts", async () => {
      const { ix, alice, bob, carol } = await loadFixture(deployFixture);
      await ix.connect(bob).createComment(POST, 1, C_URI, 0); // #1
      await ix.connect(alice).createComment(POST, 1, C_URI, 1); // #2 reply
      await ix.connect(carol).likeContent(COMMENT, 1);
      await ix.connect(bob).likeContent(COMMENT, 2);
      expect((await ix.getComment(1)).likeCount).to.equal(1n);

      await expect(ix.connect(alice).hideComment(1)).to.be.revertedWithCustomError(ix, "NotCommentAuthor");
      await expect(ix.connect(bob).hideComment(1)).to.emit(ix, "CommentHidden").withArgs(1n, POST, 1n, bob.address);
      await expect(ix.connect(bob).hideComment(1)).to.be.revertedWithCustomError(ix, "CommentAlreadyHidden");
      await expect(ix.connect(bob).hideComment(42)).to.be.revertedWithCustomError(ix, "CommentNotFound");

      const hidden = await ix.getComment(1);
      expect([hidden.hidden, hidden.author, hidden.replyCount]).to.deep.equal([true, bob.address, 1n]);
      expect((await ix.getReplies(1, 0, 10)).map((r) => r.id)).to.deep.equal([2n]); // reply preserved
      expect(await ix.getCommentCount(POST, 1)).to.equal(1n);
      await expect(ix.connect(alice).likeContent(COMMENT, 1)).to.be.revertedWithCustomError(ix, "InvalidContent");
      await expect(ix.connect(alice).createComment(POST, 1, C_URI, 1)).to.be.revertedWithCustomError(ix, "InvalidParentComment");
      await ix.connect(bob).likeContent(COMMENT, 2).catch(() => undefined); // already liked above
      await ix.connect(carol).likeContent(COMMENT, 2); // visible reply can still be liked

      await ix.connect(alice).hideComment(2);
      expect(await ix.getReplyCount(1)).to.equal(0n);
      expect(await ix.getCommentCount(POST, 1)).to.equal(0n);
    });

    it("paginates comments newest-first and replies oldest-first within bounds", async () => {
      const { ix, alice, bob } = await loadFixture(deployFixture);
      for (let i = 0; i < 4; i += 1) await ix.connect(bob).createComment(POST, 1, C_URI, 0); // #1..#4
      for (let i = 0; i < 3; i += 1) await ix.connect(alice).createComment(POST, 1, C_URI, 1); // #5..#7 replies to #1
      expect((await ix.getComments(POST, 1, 0, 3)).map((c) => c.id)).to.deep.equal([4n, 3n, 2n]);
      expect((await ix.getComments(POST, 1, 3, 3)).map((c) => c.id)).to.deep.equal([1n]);
      expect(await ix.getComments(POST, 1, 4, 3)).to.have.length(0);
      expect(await ix.getComments(POST, 1, 0, 0)).to.have.length(0);
      expect((await ix.getReplies(1, 0, 2)).map((c) => c.id)).to.deep.equal([5n, 6n]);
      expect((await ix.getReplies(1, 2, 2)).map((c) => c.id)).to.deep.equal([7n]);
      expect(await ix.getTopLevelCommentCount(POST, 1)).to.equal(4n);
      for (let i = 0; i < 52; i += 1) await ix.connect(bob).createComment(BOUNTY, 1, C_URI, 0);
      expect(await ix.getComments(BOUNTY, 1, 0, 500)).to.have.length(50);
    });
  });
});
