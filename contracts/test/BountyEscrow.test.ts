import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";

const URI = "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const SUB_URI = "ipfs://QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG";
const ORBT = (n: string) => ethers.parseUnits(n, 18);
const DAY = 24 * 60 * 60;
const REVIEW = 48 * 60 * 60;

describe("BountyEscrow", () => {
  async function deployFixture() {
    const [creator, hunter, hunter2, stranger, unregistered] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("ORBYTToken");
    const token = await Token.deploy(creator.address); // creator = treasury (10M ORBT)
    const Social = await ethers.getContractFactory("SocialRegistry");
    const social = await Social.deploy();
    for (const [signer, name] of [
      [creator, "creator"],
      [hunter, "hunter"],
      [hunter2, "hunter_two"],
      [stranger, "stranger"],
    ] as const) {
      await social.connect(signer).registerProfile(name, "");
    }
    const Escrow = await ethers.getContractFactory("BountyEscrow");
    const escrow = await Escrow.deploy(await token.getAddress(), await social.getAddress());
    await token.connect(creator).transfer(stranger.address, ORBT("1000"));
    return { token, social, escrow, creator, hunter, hunter2, stranger, unregistered };
  }

  async function openBountyFixture() {
    const base = await deployFixture();
    const { token, escrow, creator } = base;
    const deadline = (await time.latest()) + 7 * DAY;
    await token.connect(creator).approve(await escrow.getAddress(), ORBT("100"));
    await escrow.connect(creator).createBounty(URI, ORBT("100"), deadline);
    return { ...base, deadline };
  }

  async function submittedFixture() {
    const base = await openBountyFixture();
    await base.escrow.connect(base.hunter).submitSolution(1, SUB_URI);
    await base.escrow.connect(base.hunter2).submitSolution(1, SUB_URI);
    return base;
  }

  describe("deployment", () => {
    it("stores the token, registry and rules", async () => {
      const { escrow, token, social } = await loadFixture(deployFixture);
      expect(await escrow.rewardToken()).to.equal(await token.getAddress());
      expect(await escrow.socialRegistry()).to.equal(await social.getAddress());
      expect(await escrow.REVIEW_PERIOD()).to.equal(BigInt(REVIEW));
      expect(await escrow.MAX_PAGE_SIZE()).to.equal(50n);
      expect(await escrow.getBountyCount()).to.equal(0n);
    });

    it("rejects invalid token or registry addresses", async () => {
      const { token, social, creator } = await loadFixture(deployFixture);
      const Escrow = await ethers.getContractFactory("BountyEscrow");
      const t = await token.getAddress();
      const s = await social.getAddress();
      await expect(Escrow.deploy(ethers.ZeroAddress, s)).to.be.revertedWithCustomError(Escrow, "InvalidToken");
      await expect(Escrow.deploy(creator.address, s)).to.be.revertedWithCustomError(Escrow, "InvalidToken");
      await expect(Escrow.deploy(s, s)).to.be.revertedWithCustomError(Escrow, "InvalidToken");
      await expect(Escrow.deploy(t, creator.address)).to.be.revertedWithCustomError(Escrow, "InvalidRegistry");
      await expect(Escrow.deploy(t, t)).to.be.revertedWithCustomError(Escrow, "InvalidRegistry");
    });
  });

  describe("createBounty", () => {
    it("locks the exact reward and records the bounty", async () => {
      const { token, escrow, creator } = await loadFixture(deployFixture);
      const escrowAddress = await escrow.getAddress();
      const deadline = (await time.latest()) + 3 * DAY;
      const before = await token.balanceOf(creator.address);
      await token.connect(creator).approve(escrowAddress, ORBT("250"));
      const tx = await escrow.connect(creator).createBounty(URI, ORBT("250"), deadline);
      const block = await ethers.provider.getBlock((await tx.wait())!.blockNumber);

      expect(await token.balanceOf(creator.address)).to.equal(before - ORBT("250"));
      expect(await token.balanceOf(escrowAddress)).to.equal(ORBT("250"));
      expect(await escrow.totalEscrowed()).to.equal(ORBT("250"));
      expect(await token.allowance(creator.address, escrowAddress)).to.equal(0n);
      const b = await escrow.getBounty(1);
      expect(b.id).to.equal(1n);
      expect(b.creator).to.equal(creator.address);
      expect(b.metadataURI).to.equal(URI);
      expect(b.reward).to.equal(ORBT("250"));
      expect(b.createdAt).to.equal(BigInt(block!.timestamp));
      expect(b.submissionDeadline).to.equal(BigInt(deadline));
      expect(b.settlementDeadline).to.equal(BigInt(deadline + REVIEW));
      expect(b.status).to.equal(0n);
      expect(b.settledAt).to.equal(0n);
      expect(b.winningSubmissionId).to.equal(0n);
      expect(await escrow.bountyPhase(1)).to.equal(0n); // AcceptingSubmissions
      expect(await escrow.getCreatorBountyCount(creator.address)).to.equal(1n);
    });

    it("emits BountyCreated", async () => {
      const { token, escrow, creator } = await loadFixture(deployFixture);
      const deadline = (await time.latest()) + DAY;
      await token.connect(creator).approve(await escrow.getAddress(), ORBT("5"));
      await expect(escrow.connect(creator).createBounty(URI, ORBT("5"), deadline))
        .to.emit(escrow, "BountyCreated")
        .withArgs(1n, creator.address, ORBT("5"), URI, BigInt(deadline), BigInt(deadline + REVIEW));
    });

    it("rejects insufficient allowance and insufficient balance (nothing recorded)", async () => {
      const { token, escrow, creator, stranger } = await loadFixture(deployFixture);
      const deadline = (await time.latest()) + DAY;
      const escrowAddress = await escrow.getAddress();
      await token.connect(creator).approve(escrowAddress, ORBT("9"));
      await expect(escrow.connect(creator).createBounty(URI, ORBT("10"), deadline)).to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance");
      await token.connect(stranger).approve(escrowAddress, ORBT("5000"));
      await expect(escrow.connect(stranger).createBounty(URI, ORBT("5000"), deadline)).to.be.revertedWithCustomError(token, "ERC20InsufficientBalance");
      expect(await escrow.getBountyCount()).to.equal(0n);
      expect(await escrow.totalEscrowed()).to.equal(0n);
    });

    it("rejects zero reward, bad deadlines, bad URIs and unregistered creators", async () => {
      const { token, escrow, creator, unregistered } = await loadFixture(deployFixture);
      await token.connect(creator).approve(await escrow.getAddress(), ORBT("1000"));
      const now = await time.latest();
      await expect(escrow.connect(creator).createBounty(URI, 0, now + DAY)).to.be.revertedWithCustomError(escrow, "InvalidReward");
      await expect(escrow.connect(creator).createBounty(URI, ORBT("1"), now)).to.be.revertedWithCustomError(escrow, "InvalidDeadline");
      await expect(escrow.connect(creator).createBounty(URI, ORBT("1"), now - 10)).to.be.revertedWithCustomError(escrow, "InvalidDeadline");
      await expect(escrow.connect(creator).createBounty(URI, ORBT("1"), now + 400 * DAY)).to.be.revertedWithCustomError(escrow, "InvalidDeadline");
      for (const bad of ["", "ipfs://", "https://x.y/z.json", `ipfs://${"a".repeat(250)}`]) {
        await expect(escrow.connect(creator).createBounty(bad, ORBT("1"), now + DAY)).to.be.revertedWithCustomError(escrow, "InvalidMetadataURI");
      }
      await expect(escrow.connect(unregistered).createBounty(URI, ORBT("1"), now + DAY)).to.be.revertedWithCustomError(escrow, "ProfileRequired");
    });
  });

  describe("submitSolution", () => {
    it("records a submission and emits SolutionSubmitted", async () => {
      const { escrow, hunter } = await loadFixture(openBountyFixture);
      await expect(escrow.connect(hunter).submitSolution(1, SUB_URI)).to.emit(escrow, "SolutionSubmitted").withArgs(1n, 1n, hunter.address, SUB_URI);
      const s = await escrow.getSubmission(1);
      expect([s.id, s.bountyId, s.submitter, s.metadataURI]).to.deep.equal([1n, 1n, hunter.address, SUB_URI]);
      expect(await escrow.hasSubmitted(1, hunter.address)).to.equal(true);
      expect(await escrow.getSubmissionId(1, hunter.address)).to.equal(1n);
      expect((await escrow.getBounty(1)).submissionCount).to.equal(1n);
      expect(await escrow.getSubmitterSubmissionCount(hunter.address)).to.equal(1n);
    });

    it("rejects duplicates, the creator, unregistered wallets, bad URIs and unknown bounties", async () => {
      const { escrow, creator, hunter, unregistered } = await loadFixture(openBountyFixture);
      await escrow.connect(hunter).submitSolution(1, SUB_URI);
      await expect(escrow.connect(hunter).submitSolution(1, SUB_URI)).to.be.revertedWithCustomError(escrow, "AlreadySubmitted").withArgs(1n);
      await expect(escrow.connect(creator).submitSolution(1, SUB_URI)).to.be.revertedWithCustomError(escrow, "CreatorCannotSubmit");
      await expect(escrow.connect(unregistered).submitSolution(1, SUB_URI)).to.be.revertedWithCustomError(escrow, "ProfileRequired");
      const [, , hunter2] = await ethers.getSigners();
      await expect(escrow.connect(hunter2).submitSolution(1, "")).to.be.revertedWithCustomError(escrow, "InvalidMetadataURI");
      await expect(escrow.connect(hunter2).submitSolution(9, SUB_URI)).to.be.revertedWithCustomError(escrow, "BountyNotFound").withArgs(9n);
    });

    it("rejects submissions after the deadline (phase becomes UnderReview)", async () => {
      const { escrow, hunter, deadline } = await loadFixture(openBountyFixture);
      await time.increaseTo(deadline + 1);
      expect(await escrow.bountyPhase(1)).to.equal(1n);
      await expect(escrow.connect(hunter).submitSolution(1, SUB_URI)).to.be.revertedWithCustomError(escrow, "SubmissionsClosed");
    });

    it("accepts a submission exactly at the deadline", async () => {
      const { escrow, hunter, deadline } = await loadFixture(openBountyFixture);
      await time.setNextBlockTimestamp(deadline);
      await expect(escrow.connect(hunter).submitSolution(1, SUB_URI)).to.emit(escrow, "SolutionSubmitted");
    });
  });

  describe("selectWinner", () => {
    it("pays the exact reward to the winner atomically and completes the bounty", async () => {
      const { token, escrow, creator, hunter2 } = await loadFixture(submittedFixture);
      const before = await token.balanceOf(hunter2.address);
      await expect(escrow.connect(creator).selectWinner(1, 2)).to.emit(escrow, "WinnerSelected").withArgs(1n, 2n, hunter2.address, ORBT("100"));
      expect(await token.balanceOf(hunter2.address)).to.equal(before + ORBT("100"));
      expect(await token.balanceOf(await escrow.getAddress())).to.equal(0n);
      expect(await escrow.totalEscrowed()).to.equal(0n);
      const b = await escrow.getBounty(1);
      expect(b.status).to.equal(1n);
      expect(b.settledAt).to.equal(BigInt(await time.latest()));
      expect(b.winningSubmissionId).to.equal(2n);
      expect(await escrow.bountyPhase(1)).to.equal(3n);
      expect((await escrow.getWinningSubmission(1)).submitter).to.equal(hunter2.address);
    });

    it("allows selection before the submission deadline and during review", async () => {
      const { escrow, creator, deadline } = await loadFixture(submittedFixture);
      expect(await escrow.bountyPhase(1)).to.equal(0n);
      await time.increaseTo(deadline + REVIEW - 10);
      await expect(escrow.connect(creator).selectWinner(1, 1)).to.emit(escrow, "WinnerSelected");
    });

    it("rejects non-creators, foreign or unknown submissions, and double payouts", async () => {
      const { token, escrow, creator, hunter, stranger, deadline } = await loadFixture(submittedFixture);
      await expect(escrow.connect(hunter).selectWinner(1, 1)).to.be.revertedWithCustomError(escrow, "NotBountyCreator");

      // a second bounty with its own submission
      await token.connect(stranger).approve(await escrow.getAddress(), ORBT("10"));
      await escrow.connect(stranger).createBounty(URI, ORBT("10"), deadline);
      await escrow.connect(hunter).submitSolution(2, SUB_URI); // submission #3
      await expect(escrow.connect(creator).selectWinner(1, 3)).to.be.revertedWithCustomError(escrow, "InvalidSubmission").withArgs(3n);
      await expect(escrow.connect(creator).selectWinner(1, 0)).to.be.revertedWithCustomError(escrow, "InvalidSubmission");
      await expect(escrow.connect(creator).selectWinner(1, 99)).to.be.revertedWithCustomError(escrow, "InvalidSubmission");

      await escrow.connect(creator).selectWinner(1, 1);
      await expect(escrow.connect(creator).selectWinner(1, 2)).to.be.revertedWithCustomError(escrow, "BountyNotOpen");
      await expect(escrow.connect(creator).refundExpiredBounty(1)).to.be.revertedWithCustomError(escrow, "BountyNotOpen");
      // no submissions after completion (stranger hasn't submitted to #1)
      await expect(escrow.connect(stranger).submitSolution(1, SUB_URI)).to.be.revertedWithCustomError(escrow, "BountyNotOpen");
    });

    it("rejects selection after the settlement deadline", async () => {
      const { escrow, creator, deadline } = await loadFixture(submittedFixture);
      await time.increaseTo(deadline + REVIEW + 1);
      await expect(escrow.connect(creator).selectWinner(1, 1)).to.be.revertedWithCustomError(escrow, "SettlementPeriodEnded");
    });
  });

  describe("refundExpiredBounty", () => {
    it("rejects early refunds (before and during review)", async () => {
      const { escrow, creator, deadline } = await loadFixture(submittedFixture);
      await expect(escrow.connect(creator).refundExpiredBounty(1)).to.be.revertedWithCustomError(escrow, "SettlementPeriodActive");
      await time.setNextBlockTimestamp(deadline + REVIEW); // exactly at the settlement deadline
      await expect(escrow.connect(creator).refundExpiredBounty(1)).to.be.revertedWithCustomError(escrow, "SettlementPeriodActive");
    });

    it("refunds the exact reward once after the settlement deadline", async () => {
      const { token, escrow, creator, hunter, deadline } = await loadFixture(submittedFixture);
      await time.increaseTo(deadline + REVIEW + 1);
      expect(await escrow.bountyPhase(1)).to.equal(2n); // RefundAvailable
      await expect(escrow.connect(hunter).refundExpiredBounty(1)).to.be.revertedWithCustomError(escrow, "NotBountyCreator");
      const before = await token.balanceOf(creator.address);
      await expect(escrow.connect(creator).refundExpiredBounty(1)).to.emit(escrow, "BountyRefunded").withArgs(1n, creator.address, ORBT("100"));
      expect(await token.balanceOf(creator.address)).to.equal(before + ORBT("100"));
      expect(await escrow.totalEscrowed()).to.equal(0n);
      expect((await escrow.getBounty(1)).status).to.equal(2n);
      expect((await escrow.getBounty(1)).settledAt).to.equal(BigInt(await time.latest()));
      expect(await escrow.bountyPhase(1)).to.equal(4n);
      await expect(escrow.connect(creator).refundExpiredBounty(1)).to.be.revertedWithCustomError(escrow, "BountyNotOpen");
      await expect(escrow.getWinningSubmission(1)).to.be.revertedWithCustomError(escrow, "NoWinner");
    });
  });

  describe("independence and pagination", () => {
    it("keeps simultaneous bounties financially independent", async () => {
      const { token, escrow, creator, stranger, hunter, hunter2 } = await loadFixture(deployFixture);
      const escrowAddress = await escrow.getAddress();
      const now = await time.latest();
      await token.connect(creator).approve(escrowAddress, ORBT("70"));
      await escrow.connect(creator).createBounty(URI, ORBT("70"), now + DAY); // #1
      await token.connect(stranger).approve(escrowAddress, ORBT("30"));
      await escrow.connect(stranger).createBounty(URI, ORBT("30"), now + 2 * DAY); // #2
      expect(await token.balanceOf(escrowAddress)).to.equal(ORBT("100"));

      await escrow.connect(hunter).submitSolution(1, SUB_URI); // sub 1
      await escrow.connect(hunter2).submitSolution(2, SUB_URI); // sub 2
      await escrow.connect(stranger).selectWinner(2, 2);
      expect(await token.balanceOf(hunter2.address)).to.equal(ORBT("30"));
      expect(await token.balanceOf(escrowAddress)).to.equal(ORBT("70"));
      expect(await escrow.totalEscrowed()).to.equal(ORBT("70"));

      await time.increaseTo(now + DAY + REVIEW + 1);
      const before = await token.balanceOf(creator.address);
      await escrow.connect(creator).refundExpiredBounty(1);
      expect(await token.balanceOf(creator.address)).to.equal(before + ORBT("70"));
      expect(await token.balanceOf(escrowAddress)).to.equal(0n);
      expect(await token.balanceOf(hunter.address)).to.equal(0n);
    });

    it("paginates bounties, creator bounties and submissions within bounds", async () => {
      const { token, escrow, creator, stranger, hunter, hunter2 } = await loadFixture(deployFixture);
      const escrowAddress = await escrow.getAddress();
      const deadline = (await time.latest()) + 5 * DAY;
      await token.connect(creator).approve(escrowAddress, ORBT("100"));
      await token.connect(stranger).approve(escrowAddress, ORBT("100"));
      for (let i = 0; i < 3; i += 1) {
        await escrow.connect(creator).createBounty(URI, ORBT("1"), deadline);
        await escrow.connect(stranger).createBounty(URI, ORBT("1"), deadline);
      }
      // global: 6..1
      expect((await escrow.getBounties(0, 4)).map((b) => b.id)).to.deep.equal([6n, 5n, 4n, 3n]);
      expect((await escrow.getBounties(4, 4)).map((b) => b.id)).to.deep.equal([2n, 1n]);
      expect(await escrow.getBounties(6, 4)).to.have.length(0);
      expect(await escrow.getBounties(0, 0)).to.have.length(0);
      // creator owns 1,3,5
      expect((await escrow.getCreatorBounties(creator.address, 0, 10)).map((b) => b.id)).to.deep.equal([5n, 3n, 1n]);
      expect((await escrow.getCreatorBounties(creator.address, 2, 10)).map((b) => b.id)).to.deep.equal([1n]);
      // submissions: oldest first per bounty, newest first per submitter
      await escrow.connect(hunter).submitSolution(2, SUB_URI);
      await escrow.connect(hunter2).submitSolution(2, SUB_URI);
      await escrow.connect(hunter).submitSolution(4, SUB_URI);
      expect((await escrow.getBountySubmissions(2, 0, 10)).map((s) => s.submitter)).to.deep.equal([hunter.address, hunter2.address]);
      expect((await escrow.getBountySubmissions(2, 1, 10)).map((s) => s.id)).to.deep.equal([2n]);
      expect(await escrow.getBountySubmissions(2, 2, 10)).to.have.length(0);
      expect((await escrow.getSubmitterSubmissions(hunter.address, 0, 10)).map((s) => s.bountyId)).to.deep.equal([4n, 2n]);
      await expect(escrow.getBountySubmissions(99, 0, 10)).to.be.revertedWithCustomError(escrow, "BountyNotFound");
      await expect(escrow.getSubmission(0)).to.be.revertedWithCustomError(escrow, "SubmissionNotFound");
      await expect(escrow.getBounty(0)).to.be.revertedWithCustomError(escrow, "BountyNotFound");
    });

    it("caps pages at MAX_PAGE_SIZE", async () => {
      const { token, escrow, creator } = await loadFixture(deployFixture);
      await token.connect(creator).approve(await escrow.getAddress(), ORBT("100"));
      const deadline = (await time.latest()) + DAY;
      for (let i = 0; i < 52; i += 1) await escrow.connect(creator).createBounty(URI, 1n, deadline);
      expect(await escrow.getBounties(0, 500)).to.have.length(50);
      expect(await escrow.getCreatorBounties(creator.address, 0, 500)).to.have.length(50);
    });
  });
});
