// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice Minimal read interface of the deployed ORBYT SocialRegistry.
interface IBountySocialRegistry {
    function hasProfile(address account) external view returns (bool);
}

/**
 * @title BountyEscrow
 * @author ORBYT
 * @notice Social bounties paid in ORBT on Avalanche Fuji. A creator locks an
 *         ORBT reward in this contract; profile owners submit solutions until
 *         the submission deadline; the creator picks one winner until the
 *         settlement deadline (submission deadline + 48 h) and the full reward
 *         is paid to the winner in the same transaction. If no winner is picked
 *         by then, the creator can refund the reward.
 * @dev Design notes:
 *      - Creator/submitter is always `msg.sender`.
 *      - No owner/admin, no fees, no early cancellation, no proxy. Funds can
 *        only leave via `selectWinner` (to the winner) or
 *        `refundExpiredBounty` (to the creator), each at most once.
 *      - State changes happen before token transfers and every external
 *        entry point that moves tokens is `nonReentrant`.
 *      - The received amount is checked on creation, so a token that
 *        transfers less than requested (fee-on-transfer) can't under-fund a bounty.
 *      - IDs start at 1 for bounties and submissions (0 = none).
 *      - Pagination is bounded by `MAX_PAGE_SIZE`. Bounty lists are newest
 *        first; a bounty's submissions are oldest first.
 *      - The creator alone decides the winner. The contract enforces custody
 *        and payout rules, not work quality or fairness.
 */
contract BountyEscrow is ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice Stored status. Display phases are derived with `bountyPhase`.
    enum BountyStatus {
        Open,
        Completed,
        Refunded
    }

    /// @notice Derived, time-dependent phase of a bounty.
    enum BountyPhase {
        AcceptingSubmissions,
        UnderReview,
        RefundAvailable,
        Completed,
        Refunded
    }

    struct Bounty {
        address creator; // slot 0
        uint64 createdAt; // slot 0
        BountyStatus status; // slot 0
        uint64 submissionDeadline; // slot 1
        uint64 settlementDeadline; // slot 1
        uint64 settledAt; // slot 1 (0 while open)
        uint256 reward;
        uint256 winningSubmissionId;
        uint256 submissionCount;
        string metadataURI;
    }

    struct Submission {
        uint256 bountyId;
        address submitter;
        uint64 submittedAt;
        string metadataURI;
    }

    struct BountyView {
        uint256 id;
        address creator;
        string metadataURI;
        uint256 reward;
        uint64 createdAt;
        uint64 submissionDeadline;
        uint64 settlementDeadline;
        /// @dev Time of payout or refund; 0 while open.
        uint64 settledAt;
        BountyStatus status;
        uint256 winningSubmissionId;
        uint256 submissionCount;
    }

    struct SubmissionView {
        uint256 id;
        uint256 bountyId;
        address submitter;
        string metadataURI;
        uint64 submittedAt;
    }

    /// @notice Review window after the submission deadline.
    uint64 public constant REVIEW_PERIOD = 48 hours;
    /// @notice Longest allowed submission window from creation.
    uint64 public constant MAX_SUBMISSION_WINDOW = 365 days;
    uint256 public constant MAX_METADATA_URI_LENGTH = 256;
    uint256 public constant MAX_PAGE_SIZE = 50;

    bytes private constant IPFS_PREFIX = "ipfs://";

    /// @notice The ORBT token used for every reward.
    IERC20 public immutable rewardToken;
    /// @notice SocialRegistry used to check that participants have a profile.
    IBountySocialRegistry public immutable socialRegistry;

    /// @notice ORBT currently held for open bounties.
    uint256 public totalEscrowed;

    uint256 private _bountyCount;
    uint256 private _submissionCount;
    mapping(uint256 bountyId => Bounty) private _bounties;
    mapping(uint256 submissionId => Submission) private _submissions;
    mapping(uint256 bountyId => uint256[] submissionIds) private _bountySubmissions;
    mapping(uint256 bountyId => mapping(address submitter => uint256 submissionId)) private _submissionOf;
    mapping(address creator => uint256[] bountyIds) private _creatorBounties;
    mapping(address submitter => uint256[] submissionIds) private _submitterSubmissions;

    event BountyCreated(
        uint256 indexed bountyId,
        address indexed creator,
        uint256 reward,
        string metadataURI,
        uint64 submissionDeadline,
        uint64 settlementDeadline
    );
    event SolutionSubmitted(uint256 indexed bountyId, uint256 indexed submissionId, address indexed submitter, string metadataURI);
    event WinnerSelected(uint256 indexed bountyId, uint256 indexed submissionId, address indexed winner, uint256 reward);
    event BountyRefunded(uint256 indexed bountyId, address indexed creator, uint256 reward);

    error InvalidToken();
    error InvalidRegistry();
    error ProfileRequired();
    error InvalidReward();
    error InvalidDeadline();
    error InvalidMetadataURI();
    error UnexpectedTransferAmount();
    error BountyNotFound(uint256 bountyId);
    error SubmissionNotFound(uint256 submissionId);
    error BountyNotOpen(uint256 bountyId);
    error SubmissionsClosed(uint256 bountyId);
    error CreatorCannotSubmit();
    error AlreadySubmitted(uint256 submissionId);
    error NotBountyCreator(uint256 bountyId);
    error InvalidSubmission(uint256 submissionId);
    error SettlementPeriodEnded(uint256 bountyId);
    error SettlementPeriodActive(uint256 bountyId);
    error NoWinner(uint256 bountyId);

    /**
     * @param rewardToken_ Deployed ORBT token (must be a contract answering `totalSupply`).
     * @param socialRegistry_ Deployed SocialRegistry (must answer `hasProfile`).
     */
    constructor(address rewardToken_, address socialRegistry_) {
        if (rewardToken_.code.length == 0) revert InvalidToken();
        try IERC20(rewardToken_).totalSupply() returns (uint256) {} catch {
            revert InvalidToken();
        }
        if (socialRegistry_.code.length == 0) revert InvalidRegistry();
        try IBountySocialRegistry(socialRegistry_).hasProfile(address(0)) returns (bool) {} catch {
            revert InvalidRegistry();
        }
        rewardToken = IERC20(rewardToken_);
        socialRegistry = IBountySocialRegistry(socialRegistry_);
    }

    // ------------------------------------------------------------------ writes

    /**
     * @notice Creates a bounty and locks `reward` ORBT from the caller (needs a
     *         prior `approve` of at least `reward` to this contract).
     * @param metadataURI `ipfs://` URI of the bounty metadata JSON.
     * @param reward Reward in ORBT base units (18 decimals), > 0.
     * @param submissionDeadline Unix time after which submissions close.
     */
    function createBounty(string calldata metadataURI, uint256 reward, uint64 submissionDeadline)
        external
        nonReentrant
        returns (uint256 bountyId)
    {
        if (!socialRegistry.hasProfile(msg.sender)) revert ProfileRequired();
        if (reward == 0) revert InvalidReward();
        if (submissionDeadline <= block.timestamp || submissionDeadline > block.timestamp + MAX_SUBMISSION_WINDOW) {
            revert InvalidDeadline();
        }
        if (!isValidMetadataURI(metadataURI)) revert InvalidMetadataURI();

        unchecked {
            bountyId = ++_bountyCount;
        }
        uint64 settlementDeadline = submissionDeadline + REVIEW_PERIOD;
        Bounty storage bounty = _bounties[bountyId];
        bounty.creator = msg.sender;
        bounty.createdAt = uint64(block.timestamp);
        bounty.status = BountyStatus.Open;
        bounty.submissionDeadline = submissionDeadline;
        bounty.settlementDeadline = settlementDeadline;
        bounty.reward = reward;
        bounty.metadataURI = metadataURI;
        _creatorBounties[msg.sender].push(bountyId);
        totalEscrowed += reward;

        uint256 balanceBefore = rewardToken.balanceOf(address(this));
        rewardToken.safeTransferFrom(msg.sender, address(this), reward);
        if (rewardToken.balanceOf(address(this)) - balanceBefore != reward) revert UnexpectedTransferAmount();

        emit BountyCreated(bountyId, msg.sender, reward, metadataURI, submissionDeadline, settlementDeadline);
    }

    /**
     * @notice Submits a solution to an open bounty (one per wallet per bounty).
     */
    function submitSolution(uint256 bountyId, string calldata metadataURI) external returns (uint256 submissionId) {
        Bounty storage bounty = _existingBounty(bountyId);
        if (bounty.status != BountyStatus.Open) revert BountyNotOpen(bountyId);
        if (block.timestamp > bounty.submissionDeadline) revert SubmissionsClosed(bountyId);
        if (msg.sender == bounty.creator) revert CreatorCannotSubmit();
        uint256 existing = _submissionOf[bountyId][msg.sender];
        if (existing != 0) revert AlreadySubmitted(existing);
        if (!socialRegistry.hasProfile(msg.sender)) revert ProfileRequired();
        if (!isValidMetadataURI(metadataURI)) revert InvalidMetadataURI();

        unchecked {
            submissionId = ++_submissionCount;
            ++bounty.submissionCount;
        }
        _submissions[submissionId] = Submission({
            bountyId: bountyId,
            submitter: msg.sender,
            submittedAt: uint64(block.timestamp),
            metadataURI: metadataURI
        });
        _bountySubmissions[bountyId].push(submissionId);
        _submissionOf[bountyId][msg.sender] = submissionId;
        _submitterSubmissions[msg.sender].push(submissionId);

        emit SolutionSubmitted(bountyId, submissionId, msg.sender, metadataURI);
    }

    /**
     * @notice Creator picks the winning submission; the full reward is paid to
     *         its submitter in this transaction. Allowed until the settlement
     *         deadline (also before the submission deadline). Final.
     */
    function selectWinner(uint256 bountyId, uint256 submissionId) external nonReentrant {
        Bounty storage bounty = _existingBounty(bountyId);
        if (msg.sender != bounty.creator) revert NotBountyCreator(bountyId);
        if (bounty.status != BountyStatus.Open) revert BountyNotOpen(bountyId);
        if (block.timestamp > bounty.settlementDeadline) revert SettlementPeriodEnded(bountyId);
        Submission storage submission = _submissions[submissionId];
        if (submissionId == 0 || submission.bountyId != bountyId) revert InvalidSubmission(submissionId);

        uint256 reward = bounty.reward;
        address winner = submission.submitter;
        bounty.status = BountyStatus.Completed;
        bounty.winningSubmissionId = submissionId;
        bounty.settledAt = uint64(block.timestamp);
        totalEscrowed -= reward;

        rewardToken.safeTransfer(winner, reward);
        emit WinnerSelected(bountyId, submissionId, winner, reward);
    }

    /**
     * @notice Returns the reward to the creator after the settlement deadline
     *         when no winner was selected.
     */
    function refundExpiredBounty(uint256 bountyId) external nonReentrant {
        Bounty storage bounty = _existingBounty(bountyId);
        if (msg.sender != bounty.creator) revert NotBountyCreator(bountyId);
        if (bounty.status != BountyStatus.Open) revert BountyNotOpen(bountyId);
        if (block.timestamp <= bounty.settlementDeadline) revert SettlementPeriodActive(bountyId);

        uint256 reward = bounty.reward;
        bounty.status = BountyStatus.Refunded;
        bounty.settledAt = uint64(block.timestamp);
        totalEscrowed -= reward;

        rewardToken.safeTransfer(msg.sender, reward);
        emit BountyRefunded(bountyId, msg.sender, reward);
    }

    // ------------------------------------------------------------------- reads

    function bountyExists(uint256 bountyId) public view returns (bool) {
        return bountyId != 0 && bountyId <= _bountyCount;
    }

    function getBounty(uint256 bountyId) external view returns (BountyView memory) {
        _existingBounty(bountyId);
        return _bountyView(bountyId);
    }

    function getBountyCount() external view returns (uint256) {
        return _bountyCount;
    }

    function getSubmissionCount() external view returns (uint256) {
        return _submissionCount;
    }

    /// @notice Time-dependent phase derived from stored status and deadlines.
    function bountyPhase(uint256 bountyId) external view returns (BountyPhase) {
        Bounty storage bounty = _existingBounty(bountyId);
        if (bounty.status == BountyStatus.Completed) return BountyPhase.Completed;
        if (bounty.status == BountyStatus.Refunded) return BountyPhase.Refunded;
        if (block.timestamp <= bounty.submissionDeadline) return BountyPhase.AcceptingSubmissions;
        if (block.timestamp <= bounty.settlementDeadline) return BountyPhase.UnderReview;
        return BountyPhase.RefundAvailable;
    }

    /// @notice Page of all bounties, newest first (`offset` 0 = latest).
    function getBounties(uint256 offset, uint256 limit) external view returns (BountyView[] memory page) {
        uint256 total = _bountyCount;
        uint256 size = _pageSize(total, offset, limit);
        page = new BountyView[](size);
        for (uint256 i = 0; i < size; ) {
            page[i] = _bountyView(total - offset - i);
            unchecked {
                ++i;
            }
        }
    }

    function getCreatorBountyCount(address creator) external view returns (uint256) {
        return _creatorBounties[creator].length;
    }

    /// @notice Page of bounties created by `creator`, newest first.
    function getCreatorBounties(address creator, uint256 offset, uint256 limit) external view returns (BountyView[] memory page) {
        uint256[] storage ids = _creatorBounties[creator];
        uint256 total = ids.length;
        uint256 size = _pageSize(total, offset, limit);
        page = new BountyView[](size);
        for (uint256 i = 0; i < size; ) {
            page[i] = _bountyView(ids[total - 1 - offset - i]);
            unchecked {
                ++i;
            }
        }
    }

    function getSubmission(uint256 submissionId) external view returns (SubmissionView memory) {
        if (submissionId == 0 || submissionId > _submissionCount) revert SubmissionNotFound(submissionId);
        return _submissionView(submissionId);
    }

    /// @notice Page of a bounty's submissions, oldest first (`offset` 0 = first submitted).
    function getBountySubmissions(uint256 bountyId, uint256 offset, uint256 limit) external view returns (SubmissionView[] memory page) {
        _existingBounty(bountyId);
        uint256[] storage ids = _bountySubmissions[bountyId];
        uint256 size = _pageSize(ids.length, offset, limit);
        page = new SubmissionView[](size);
        for (uint256 i = 0; i < size; ) {
            page[i] = _submissionView(ids[offset + i]);
            unchecked {
                ++i;
            }
        }
    }

    function getSubmitterSubmissionCount(address submitter) external view returns (uint256) {
        return _submitterSubmissions[submitter].length;
    }

    /// @notice Page of submissions made by `submitter`, newest first.
    function getSubmitterSubmissions(address submitter, uint256 offset, uint256 limit) external view returns (SubmissionView[] memory page) {
        uint256[] storage ids = _submitterSubmissions[submitter];
        uint256 total = ids.length;
        uint256 size = _pageSize(total, offset, limit);
        page = new SubmissionView[](size);
        for (uint256 i = 0; i < size; ) {
            page[i] = _submissionView(ids[total - 1 - offset - i]);
            unchecked {
                ++i;
            }
        }
    }

    /// @notice Submission ID of `submitter` for `bountyId`, or 0 if none.
    function getSubmissionId(uint256 bountyId, address submitter) external view returns (uint256) {
        return _submissionOf[bountyId][submitter];
    }

    function hasSubmitted(uint256 bountyId, address submitter) external view returns (bool) {
        return _submissionOf[bountyId][submitter] != 0;
    }

    /// @notice Winning submission of a completed bounty. Reverts `NoWinner` otherwise.
    function getWinningSubmission(uint256 bountyId) external view returns (SubmissionView memory) {
        Bounty storage bounty = _existingBounty(bountyId);
        if (bounty.winningSubmissionId == 0) revert NoWinner(bountyId);
        return _submissionView(bounty.winningSubmissionId);
    }

    /// @notice `ipfs://` + content, ≤ 256 bytes, printable non-space ASCII. Empty is invalid.
    function isValidMetadataURI(string calldata uri) public pure returns (bool) {
        bytes calldata b = bytes(uri);
        if (b.length > MAX_METADATA_URI_LENGTH || b.length <= IPFS_PREFIX.length) return false;
        for (uint256 i = 0; i < b.length; ) {
            if (i < IPFS_PREFIX.length) {
                if (b[i] != IPFS_PREFIX[i]) return false;
            } else if (uint8(b[i]) <= 0x20 || uint8(b[i]) >= 0x7f) {
                return false;
            }
            unchecked {
                ++i;
            }
        }
        return true;
    }

    // ---------------------------------------------------------------- internal

    function _existingBounty(uint256 bountyId) private view returns (Bounty storage) {
        if (!bountyExists(bountyId)) revert BountyNotFound(bountyId);
        return _bounties[bountyId];
    }

    function _bountyView(uint256 bountyId) private view returns (BountyView memory) {
        Bounty storage b = _bounties[bountyId];
        return BountyView({
            id: bountyId,
            creator: b.creator,
            metadataURI: b.metadataURI,
            reward: b.reward,
            createdAt: b.createdAt,
            submissionDeadline: b.submissionDeadline,
            settlementDeadline: b.settlementDeadline,
            settledAt: b.settledAt,
            status: b.status,
            winningSubmissionId: b.winningSubmissionId,
            submissionCount: b.submissionCount
        });
    }

    function _submissionView(uint256 submissionId) private view returns (SubmissionView memory) {
        Submission storage s = _submissions[submissionId];
        return SubmissionView({
            id: submissionId,
            bountyId: s.bountyId,
            submitter: s.submitter,
            metadataURI: s.metadataURI,
            submittedAt: s.submittedAt
        });
    }

    function _pageSize(uint256 total, uint256 offset, uint256 limit) private pure returns (uint256) {
        if (offset >= total || limit == 0) return 0;
        uint256 size = limit > MAX_PAGE_SIZE ? MAX_PAGE_SIZE : limit;
        uint256 remaining = total - offset;
        return size > remaining ? remaining : size;
    }
}
