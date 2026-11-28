import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";

const CID_URI = "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";

describe("SocialRegistry", () => {
  async function deployFixture() {
    const [alice, bob, carol] = await ethers.getSigners();
    const Registry = await ethers.getContractFactory("SocialRegistry");
    const registry = await Registry.deploy();
    await registry.waitForDeployment();
    return { registry, alice, bob, carol };
  }

  async function registeredFixture() {
    const base = await deployFixture();
    await base.registry.connect(base.alice).registerProfile("alice", "");
    return base;
  }

  describe("registration", () => {
    it("registers a profile owned by msg.sender with a block timestamp", async () => {
      const { registry, alice } = await loadFixture(deployFixture);
      const tx = await registry.connect(alice).registerProfile("alex_web3", CID_URI);
      const receipt = await tx.wait();
      const block = await ethers.provider.getBlock(receipt!.blockNumber);

      const profile = await registry.getProfile(alice.address);
      expect(profile.username).to.equal("alex_web3");
      expect(profile.metadataURI).to.equal(CID_URI);
      expect(profile.exists).to.equal(true);
      expect(profile.registeredAt).to.equal(BigInt(block!.timestamp));
      expect(await registry.hasProfile(alice.address)).to.equal(true);
      expect(await registry.getAddressByUsername("alex_web3")).to.equal(alice.address);
    });

    it("emits ProfileRegistered with indexed account and username hash", async () => {
      const { registry, alice } = await loadFixture(deployFixture);
      const next = (await time.latest()) + 10;
      await time.setNextBlockTimestamp(next);
      await expect(registry.connect(alice).registerProfile("hamza", ""))
        .to.emit(registry, "ProfileRegistered")
        .withArgs(alice.address, ethers.keccak256(ethers.toUtf8Bytes("hamza")), "hamza", "", next);
    });

    it("allows an empty metadata URI", async () => {
      const { registry, alice } = await loadFixture(deployFixture);
      await registry.connect(alice).registerProfile("moonwalker", "");
      expect((await registry.getProfile(alice.address)).metadataURI).to.equal("");
    });

    it("returns an empty profile for unregistered wallets", async () => {
      const { registry, bob } = await loadFixture(deployFixture);
      const profile = await registry.getProfile(bob.address);
      expect(profile.exists).to.equal(false);
      expect(profile.username).to.equal("");
      expect(profile.registeredAt).to.equal(BigInt(0));
      expect(await registry.hasProfile(bob.address)).to.equal(false);
      expect(await registry.getAddressByUsername("nobody")).to.equal(ethers.ZeroAddress);
    });

    it("reports availability before and after registration", async () => {
      const { registry, alice } = await loadFixture(deployFixture);
      expect(await registry.isUsernameAvailable("developer123")).to.equal(true);
      await registry.connect(alice).registerProfile("developer123", "");
      expect(await registry.isUsernameAvailable("developer123")).to.equal(false);
      expect(await registry.isUsernameAvailable("Bad Name")).to.equal(false);
    });

    it("rejects a duplicate username from another wallet", async () => {
      const { registry, bob } = await loadFixture(registeredFixture);
      await expect(registry.connect(bob).registerProfile("alice", "")).to.be.revertedWithCustomError(
        registry,
        "UsernameTaken"
      );
    });

    it("rejects a second profile for the same wallet", async () => {
      const { registry, alice } = await loadFixture(registeredFixture);
      await expect(registry.connect(alice).registerProfile("alice_two", "")).to.be.revertedWithCustomError(
        registry,
        "AlreadyRegistered"
      );
    });
  });

  describe("username rules (enforced on-chain)", () => {
    const invalid: Array<[string, string]> = [
      ["too short", "ab"],
      ["too long (25)", "a".repeat(25)],
      ["uppercase", "HelloWorld"],
      ["whitespace", "hello world"],
      ["leading space", " hello"],
      ["@ symbol", "user@123"],
      ["exclamation", "developer!"],
      ["hyphen", "alex-web3"],
      ["dot", "alex.web3"],
      ["unicode", "héllo"],
      ["empty", ""],
    ];

    for (const [label, name] of invalid) {
      it(`rejects ${label}: "${name}"`, async () => {
        const { registry, alice } = await loadFixture(deployFixture);
        await expect(registry.connect(alice).registerProfile(name, "")).to.be.revertedWithCustomError(
          registry,
          "InvalidUsername"
        );
        expect(await registry.isValidUsername(name)).to.equal(false);
      });
    }

    it("accepts boundary lengths and allowed characters", async () => {
      const { registry, alice, bob } = await loadFixture(deployFixture);
      expect(await registry.isValidUsername("abc")).to.equal(true);
      expect(await registry.isValidUsername("a".repeat(24))).to.equal(true);
      expect(await registry.isValidUsername("_a_0_9_z_")).to.equal(true);
      await registry.connect(alice).registerProfile("abc", "");
      await registry.connect(bob).registerProfile("z".repeat(24), "");
    });
  });

  describe("metadata", () => {
    it("lets the owner update metadata without changing username or timestamp", async () => {
      const { registry, alice } = await loadFixture(registeredFixture);
      const before = await registry.getProfile(alice.address);
      await time.increase(60);
      await expect(registry.connect(alice).updateProfileMetadata(CID_URI))
        .to.emit(registry, "ProfileMetadataUpdated")
        .withArgs(alice.address, CID_URI);
      const after = await registry.getProfile(alice.address);
      expect(after.metadataURI).to.equal(CID_URI);
      expect(after.username).to.equal(before.username);
      expect(after.registeredAt).to.equal(before.registeredAt);
    });

    it("allows clearing metadata back to empty", async () => {
      const { registry, alice } = await loadFixture(registeredFixture);
      await registry.connect(alice).updateProfileMetadata(CID_URI);
      await registry.connect(alice).updateProfileMetadata("");
      expect((await registry.getProfile(alice.address)).metadataURI).to.equal("");
    });

    it("rejects updates from unregistered wallets", async () => {
      const { registry, bob } = await loadFixture(registeredFixture);
      await expect(registry.connect(bob).updateProfileMetadata(CID_URI)).to.be.revertedWithCustomError(
        registry,
        "NotRegistered"
      );
    });

    it("one wallet cannot modify another wallet's profile", async () => {
      const { registry, alice, bob } = await loadFixture(registeredFixture);
      await registry.connect(bob).registerProfile("bob", "");
      await registry.connect(bob).updateProfileMetadata(CID_URI);
      expect((await registry.getProfile(alice.address)).metadataURI).to.equal("");
      expect((await registry.getProfile(bob.address)).metadataURI).to.equal(CID_URI);
    });

    const badUris: Array<[string, string]> = [
      ["non-ipfs scheme", "https://example.com/profile.json"],
      ["prefix only", "ipfs://"],
      ["uppercase scheme", "IPFS://bafy"],
      ["contains a space", "ipfs://bafy abc"],
      ["too long (257 bytes)", "ipfs://" + "a".repeat(250)],
    ];
    for (const [label, uri] of badUris) {
      it(`rejects metadata URI: ${label}`, async () => {
        const { registry, alice, bob } = await loadFixture(registeredFixture);
        await expect(registry.connect(alice).updateProfileMetadata(uri)).to.be.revertedWithCustomError(
          registry,
          "InvalidMetadataURI"
        );
        await expect(registry.connect(bob).registerProfile("bob", uri)).to.be.revertedWithCustomError(
          registry,
          "InvalidMetadataURI"
        );
      });
    }

    it("accepts a URI of exactly 256 bytes", async () => {
      const { registry, alice } = await loadFixture(registeredFixture);
      const uri = "ipfs://" + "a".repeat(249);
      expect(uri.length).to.equal(256);
      await registry.connect(alice).updateProfileMetadata(uri);
    });
  });
});
