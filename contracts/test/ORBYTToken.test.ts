import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";

const DECIMALS = BigInt(18);
const ONE = BigInt(10) ** DECIMALS;
const INITIAL_SUPPLY = BigInt(10_000_000) * ONE;

describe("ORBYTToken", () => {
  async function deployFixture() {
    const [deployer, treasury, alice, bob] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("ORBYTToken", deployer);
    const token = await Token.deploy(treasury.address);
    await token.waitForDeployment();
    return { token, Token, deployer, treasury, alice, bob };
  }

  describe("deployment", () => {
    it("has the correct name, symbol and decimals", async () => {
      const { token } = await loadFixture(deployFixture);
      expect(await token.name()).to.equal("ORBYT");
      expect(await token.symbol()).to.equal("ORBT");
      expect(await token.decimals()).to.equal(18);
    });

    it("mints exactly 10,000,000 ORBT to the treasury", async () => {
      const { token, treasury, deployer } = await loadFixture(deployFixture);
      expect(await token.totalSupply()).to.equal(INITIAL_SUPPLY);
      expect(await token.INITIAL_SUPPLY()).to.equal(INITIAL_SUPPLY);
      expect(await token.balanceOf(treasury.address)).to.equal(INITIAL_SUPPLY);
      expect(await token.balanceOf(deployer.address)).to.equal(BigInt(0));
      expect(await token.treasury()).to.equal(treasury.address);
    });

    it("emits a mint Transfer event from the zero address", async () => {
      const { Token, treasury } = await loadFixture(deployFixture);
      const token = await Token.deploy(treasury.address);
      await expect(token.deploymentTransaction())
        .to.emit(token, "Transfer")
        .withArgs(ethers.ZeroAddress, treasury.address, INITIAL_SUPPLY);
    });

    it("rejects the zero address as treasury", async () => {
      const { Token } = await loadFixture(deployFixture);
      await expect(Token.deploy(ethers.ZeroAddress)).to.be.revertedWithCustomError(
        Token,
        "InvalidTreasury"
      );
    });
  });

  describe("transfers", () => {
    it("transfers tokens and updates both balances", async () => {
      const { token, treasury, alice } = await loadFixture(deployFixture);
      const amount = BigInt(1_234) * ONE;
      await expect(token.connect(treasury).transfer(alice.address, amount))
        .to.emit(token, "Transfer")
        .withArgs(treasury.address, alice.address, amount);
      expect(await token.balanceOf(alice.address)).to.equal(amount);
      expect(await token.balanceOf(treasury.address)).to.equal(INITIAL_SUPPLY - amount);
      expect(await token.totalSupply()).to.equal(INITIAL_SUPPLY);
    });

    it("rejects transfers exceeding the balance", async () => {
      const { token, alice, bob } = await loadFixture(deployFixture);
      await expect(token.connect(alice).transfer(bob.address, BigInt(1)))
        .to.be.revertedWithCustomError(token, "ERC20InsufficientBalance")
        .withArgs(alice.address, BigInt(0), BigInt(1));
    });

    it("rejects transfers to the zero address", async () => {
      const { token, treasury } = await loadFixture(deployFixture);
      await expect(token.connect(treasury).transfer(ethers.ZeroAddress, ONE))
        .to.be.revertedWithCustomError(token, "ERC20InvalidReceiver")
        .withArgs(ethers.ZeroAddress);
    });
  });

  describe("allowances", () => {
    it("approves and tracks allowance with an Approval event", async () => {
      const { token, treasury, alice } = await loadFixture(deployFixture);
      const amount = BigInt(500) * ONE;
      await expect(token.connect(treasury).approve(alice.address, amount))
        .to.emit(token, "Approval")
        .withArgs(treasury.address, alice.address, amount);
      expect(await token.allowance(treasury.address, alice.address)).to.equal(amount);
    });

    it("transferFrom moves tokens and decreases the allowance", async () => {
      const { token, treasury, alice, bob } = await loadFixture(deployFixture);
      const approved = BigInt(500) * ONE;
      const spent = BigInt(200) * ONE;
      await token.connect(treasury).approve(alice.address, approved);
      await expect(token.connect(alice).transferFrom(treasury.address, bob.address, spent))
        .to.emit(token, "Transfer")
        .withArgs(treasury.address, bob.address, spent);
      expect(await token.balanceOf(bob.address)).to.equal(spent);
      expect(await token.allowance(treasury.address, alice.address)).to.equal(approved - spent);
    });

    it("rejects transferFrom without sufficient allowance", async () => {
      const { token, treasury, alice, bob } = await loadFixture(deployFixture);
      await expect(token.connect(alice).transferFrom(treasury.address, bob.address, ONE))
        .to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance")
        .withArgs(alice.address, BigInt(0), ONE);

      await token.connect(treasury).approve(alice.address, ONE);
      await expect(
        token.connect(alice).transferFrom(treasury.address, bob.address, ONE + BigInt(1))
      ).to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance");
    });
  });

  describe("fixed supply", () => {
    it("exposes no mint, burn, owner or admin functions", async () => {
      const { token } = await loadFixture(deployFixture);
      const fragments = token.interface.fragments
        .filter((f) => f.type === "function")
        .map((f) => (f as { name: string }).name);
      for (const forbidden of ["mint", "burn", "burnFrom", "owner", "transferOwnership", "pause"]) {
        expect(fragments).to.not.include(forbidden);
      }
    });

    it("keeps total supply constant after many transfers", async () => {
      const { token, treasury, alice, bob } = await loadFixture(deployFixture);
      await token.connect(treasury).transfer(alice.address, BigInt(10) * ONE);
      await token.connect(alice).transfer(bob.address, BigInt(3) * ONE);
      await token.connect(bob).transfer(treasury.address, BigInt(1) * ONE);
      expect(await token.totalSupply()).to.equal(INITIAL_SUPPLY);
    });
  });
});
