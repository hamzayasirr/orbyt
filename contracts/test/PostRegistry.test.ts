import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";

const URI_A = "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const URI_B = "ipfs://bafkreidvbhs33ighmljlvr7zbv2ywwzcmp5adtf4kqvlly67cy56bdtmve";

describe("PostRegistry", () => {
  async function deployFixture() {
    const [alice, bob, carol] = await ethers.getSigners();
    const Social = await ethers.getContractFactory("SocialRegistry");
    const social = await Social.deploy();
    await social.waitForDeployment();
    await social.connect(alice).registerProfile("alice", "");
    await social.connect(bob).registerProfile("bob", "");

    const Posts = await ethers.getContractFactory("PostRegistry");
    const posts = await Posts.deploy(await social.getAddress());
    await posts.waitForDeployment();
    return { social, posts, alice, bob, carol };
  }

  describe("deployment", () => {
    it("stores the SocialRegistry and constants", async () => {
      const { social, posts } = await loadFixture(deployFixture);
      expect(await posts.socialRegistry()).to.equal(await social.getAddress());
      expect(await posts.FIRST_POST_ID()).to.equal(1n);
      expect(await posts.MAX_METADATA_URI_LENGTH()).to.equal(256n);
      expect(await posts.MAX_PAGE_SIZE()).to.equal(50n);
      expect(await posts.getPostCount()).to.equal(0n);
    });

    it("rejects the zero address, a wallet and a non-registry contract", async () => {
      const [alice] = await ethers.getSigners();
      const Posts = await ethers.getContractFactory("PostRegistry");
      await expect(Posts.deploy(ethers.ZeroAddress)).to.be.revertedWithCustomError(Posts, "InvalidRegistry");
      await expect(Posts.deploy(alice.address)).to.be.revertedWithCustomError(Posts, "InvalidRegistry");

      const Token = await ethers.getContractFactory("ORBYTToken");
      const token = await Token.deploy(alice.address);
      await expect(Posts.deploy(await token.getAddress())).to.be.revertedWithCustomError(Posts, "InvalidRegistry");
    });
  });

  describe("createPost", () => {
    it("creates a post owned by msg.sender with a block timestamp", async () => {
      const { posts, alice } = await loadFixture(deployFixture);
      const tx = await posts.connect(alice).createPost(URI_A);
      const receipt = await tx.wait();
      const block = await ethers.provider.getBlock(receipt!.blockNumber);

      const post = await posts.getPost(1);
      expect(post.id).to.equal(1n);
      expect(post.author).to.equal(alice.address);
      expect(post.metadataURI).to.equal(URI_A);
      expect(post.createdAt).to.equal(BigInt(block!.timestamp));
      expect(post.updatedAt).to.equal(0n);
      expect(post.hidden).to.equal(false);
    });

    it("emits PostCreated with id, author, URI and timestamp", async () => {
      const { posts, alice } = await loadFixture(deployFixture);
      const next = (await time.latest()) + 10;
      await time.setNextBlockTimestamp(next);
      await expect(posts.connect(alice).createPost(URI_A))
        .to.emit(posts, "PostCreated")
        .withArgs(1n, alice.address, URI_A, BigInt(next));
    });

    it("assigns unique sequential IDs starting at 1 across authors", async () => {
      const { posts, alice, bob } = await loadFixture(deployFixture);
      await posts.connect(alice).createPost(URI_A);
      await posts.connect(bob).createPost(URI_B);
      await posts.connect(alice).createPost(URI_B);
      expect(await posts.getPostCount()).to.equal(3n);
      expect((await posts.getPost(1)).author).to.equal(alice.address);
      expect((await posts.getPost(2)).author).to.equal(bob.address);
      expect((await posts.getPost(3)).author).to.equal(alice.address);
      expect(await posts.getAuthorPostCount(alice.address)).to.equal(2n);
      expect(await posts.getAuthorPostCount(bob.address)).to.equal(1n);
    });

    it("returns the new post ID from a static call", async () => {
      const { posts, alice } = await loadFixture(deployFixture);
      expect(await posts.connect(alice).createPost.staticCall(URI_A)).to.equal(1n);
    });

    it("rejects wallets without a SocialRegistry profile", async () => {
      const { posts, carol } = await loadFixture(deployFixture);
      await expect(posts.connect(carol).createPost(URI_A)).to.be.revertedWithCustomError(posts, "ProfileRequired");
    });

    it("accepts a wallet as soon as it registers a profile", async () => {
      const { social, posts, carol } = await loadFixture(deployFixture);
      await social.connect(carol).registerProfile("carol", "");
      await expect(posts.connect(carol).createPost(URI_A)).to.emit(posts, "PostCreated");
    });

    it("rejects empty, non-ipfs, malformed and over-long URIs", async () => {
      const { posts, alice } = await loadFixture(deployFixture);
      const bad = [
        "",
        "ipfs://",
        "https://example.com/post.json",
        "IPFS://bafy",
        "ipfs://bafy with space",
        "ipfs://bafyé",
        `ipfs://${"a".repeat(250)}`, // 257 bytes
      ];
      for (const uri of bad) {
        await expect(posts.connect(alice).createPost(uri)).to.be.revertedWithCustomError(posts, "InvalidMetadataURI");
      }
    });

    it("accepts a URI of exactly 256 bytes", async () => {
      const { posts, alice } = await loadFixture(deployFixture);
      const uri = `ipfs://${"a".repeat(249)}`;
      expect(uri.length).to.equal(256);
      await expect(posts.connect(alice).createPost(uri)).to.emit(posts, "PostCreated");
    });
  });

  describe("reads", () => {
    it("handles nonexistent IDs (0, past the end)", async () => {
      const { posts, alice } = await loadFixture(deployFixture);
      await posts.connect(alice).createPost(URI_A);
      expect(await posts.postExists(0)).to.equal(false);
      expect(await posts.postExists(1)).to.equal(true);
      expect(await posts.postExists(2)).to.equal(false);
      await expect(posts.getPost(0)).to.be.revertedWithCustomError(posts, "PostNotFound").withArgs(0n);
      await expect(posts.getPost(2)).to.be.revertedWithCustomError(posts, "PostNotFound").withArgs(2n);
    });

    it("paginates author posts newest first with bounds", async () => {
      const { posts, alice, bob } = await loadFixture(deployFixture);
      for (let i = 0; i < 5; i += 1) {
        await posts.connect(alice).createPost(URI_A);
        await posts.connect(bob).createPost(URI_B);
      }
      // alice owns 1,3,5,7,9
      const first = await posts.getAuthorPosts(alice.address, 0, 2);
      expect(first.map((p) => p.id)).to.deep.equal([9n, 7n]);
      const second = await posts.getAuthorPosts(alice.address, 2, 2);
      expect(second.map((p) => p.id)).to.deep.equal([5n, 3n]);
      const last = await posts.getAuthorPosts(alice.address, 4, 2);
      expect(last.map((p) => p.id)).to.deep.equal([1n]);
      expect(await posts.getAuthorPosts(alice.address, 5, 2)).to.have.length(0);
      expect(await posts.getAuthorPosts(alice.address, 0, 0)).to.have.length(0);
      expect(await posts.getAuthorPosts(alice.address, 99, 10)).to.have.length(0);
      const all = await posts.getAuthorPosts(alice.address, 0, 100);
      expect(all.every((p) => p.author === alice.address)).to.equal(true);
      expect(all).to.have.length(5);
      // an author with no posts
      const [, , carol] = await ethers.getSigners();
      expect(await posts.getAuthorPosts(carol.address, 0, 10)).to.have.length(0);
    });

    it("caps page size at MAX_PAGE_SIZE", async () => {
      const { posts, alice } = await loadFixture(deployFixture);
      for (let i = 0; i < 52; i += 1) await posts.connect(alice).createPost(URI_A);
      expect(await posts.getAuthorPosts(alice.address, 0, 1000)).to.have.length(50);
      expect(await posts.getRecentPosts(0, 1000)).to.have.length(50);
      const tail = await posts.getRecentPosts(50, 50);
      expect(tail.map((p) => p.id)).to.deep.equal([2n, 1n]);
    });

    it("lists recent posts across authors newest first", async () => {
      const { posts, alice, bob } = await loadFixture(deployFixture);
      await posts.connect(alice).createPost(URI_A);
      await posts.connect(bob).createPost(URI_B);
      await posts.connect(alice).createPost(URI_B);
      const page = await posts.getRecentPosts(0, 10);
      expect(page.map((p) => p.id)).to.deep.equal([3n, 2n, 1n]);
      expect(page.map((p) => p.author)).to.deep.equal([alice.address, bob.address, alice.address]);
      expect(await posts.getRecentPosts(3, 10)).to.have.length(0);
    });
  });

  describe("updatePost", () => {
    it("lets the author replace the URI, keeping author and createdAt", async () => {
      const { posts, alice } = await loadFixture(deployFixture);
      await posts.connect(alice).createPost(URI_A);
      const before = await posts.getPost(1);
      const next = (await time.latest()) + 60;
      await time.setNextBlockTimestamp(next);
      await expect(posts.connect(alice).updatePost(1, URI_B))
        .to.emit(posts, "PostUpdated")
        .withArgs(1n, alice.address, URI_B, BigInt(next));
      const after = await posts.getPost(1);
      expect(after.metadataURI).to.equal(URI_B);
      expect(after.author).to.equal(before.author);
      expect(after.createdAt).to.equal(before.createdAt);
      expect(after.updatedAt).to.equal(BigInt(next));
    });

    it("rejects updates by other wallets, invalid URIs and unknown posts", async () => {
      const { posts, alice, bob } = await loadFixture(deployFixture);
      await posts.connect(alice).createPost(URI_A);
      await expect(posts.connect(bob).updatePost(1, URI_B)).to.be.revertedWithCustomError(posts, "NotPostAuthor").withArgs(1n);
      await expect(posts.connect(alice).updatePost(1, "")).to.be.revertedWithCustomError(posts, "InvalidMetadataURI");
      await expect(posts.connect(alice).updatePost(7, URI_B)).to.be.revertedWithCustomError(posts, "PostNotFound").withArgs(7n);
    });
  });

  describe("hidePost", () => {
    it("lets the author hide a post; the record stays readable", async () => {
      const { posts, alice } = await loadFixture(deployFixture);
      await posts.connect(alice).createPost(URI_A);
      await posts.connect(alice).createPost(URI_B);
      expect(await posts.getAuthorActivePostCount(alice.address)).to.equal(2n);

      await expect(posts.connect(alice).hidePost(1)).to.emit(posts, "PostHidden");
      const hidden = await posts.getPost(1);
      expect(hidden.hidden).to.equal(true);
      expect(hidden.author).to.equal(alice.address);
      expect(hidden.metadataURI).to.equal(URI_A);
      expect(await posts.postExists(1)).to.equal(true);
      expect(await posts.getAuthorActivePostCount(alice.address)).to.equal(1n);
      expect(await posts.getAuthorPostCount(alice.address)).to.equal(2n);
      // listings keep the hidden record (flagged) so offsets stay stable
      const page = await posts.getAuthorPosts(alice.address, 0, 10);
      expect(page.map((p) => [p.id, p.hidden])).to.deep.equal([
        [2n, false],
        [1n, true],
      ]);
    });

    it("emits PostHidden with id, author and timestamp", async () => {
      const { posts, alice } = await loadFixture(deployFixture);
      await posts.connect(alice).createPost(URI_A);
      const next = (await time.latest()) + 5;
      await time.setNextBlockTimestamp(next);
      await expect(posts.connect(alice).hidePost(1)).to.emit(posts, "PostHidden").withArgs(1n, alice.address, BigInt(next));
    });

    it("rejects hiding by other wallets, twice, unknown posts, and updating a hidden post", async () => {
      const { posts, alice, bob } = await loadFixture(deployFixture);
      await posts.connect(alice).createPost(URI_A);
      await expect(posts.connect(bob).hidePost(1)).to.be.revertedWithCustomError(posts, "NotPostAuthor");
      await posts.connect(alice).hidePost(1);
      await expect(posts.connect(alice).hidePost(1)).to.be.revertedWithCustomError(posts, "PostIsHidden").withArgs(1n);
      await expect(posts.connect(alice).updatePost(1, URI_B)).to.be.revertedWithCustomError(posts, "PostIsHidden");
      await expect(posts.connect(alice).hidePost(9)).to.be.revertedWithCustomError(posts, "PostNotFound");
    });
  });
});
