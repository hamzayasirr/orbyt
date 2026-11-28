// Sources flattened with hardhat v2.30.0 https://hardhat.org

// SPDX-License-Identifier: MIT

// File contracts/SocialInteractions.sol

// Original license: SPDX_License_Identifier: MIT
pragma solidity 0.8.24;

interface IInteractionsSocialRegistry {
    function hasProfile(address account) external view returns (bool);
}

interface IInteractionsPostRegistry {
    struct PostView {
        uint256 id;
        address author;
        string metadataURI;
        uint64 createdAt;
        uint64 updatedAt;
        bool hidden;
    }

    function postExists(uint256 postId) external view returns (bool);

    function getPost(uint256 postId) external view returns (PostView memory);
}

interface IInteractionsBountyEscrow {
    function bountyExists(uint256 bountyId) external view returns (bool);
}

/**
 * @title SocialInteractions
 * @author ORBYT
 * @notice Likes, comments and one-level threaded replies for ORBYT posts
 *         (PostRegistry) and bounties (BountyEscrow) on Avalanche Fuji.
 *         Comment text lives on IPFS; authorship, threading, timestamps,
 *         visibility and counts live here.
 * @dev Design notes:
 *      - Targets are `(ContentType, id)`; post #1 and bounty #1 are different
 *        targets. Comments can be liked as `(Comment, commentId)`.
 *      - Author/liker is always `msg.sender`, which must own a SocialRegistry profile.
 *      - Discussion is allowed on any existing bounty (any status) and any
 *        non-hidden post. Hidden comments can't be liked or replied to.
 *      - Threads are one level deep: a reply to a reply joins the same thread
 *        (`threadRootId`) and records whom it answers (`replyToCommentId`).
 *      - `getCommentCount` = active (non-hidden) top-level comments + replies.
 *        `getReplyCount` = active replies in a thread.
 *      - Hiding only flags the record (IPFS content isn't deleted). Lists keep
 *        hidden comments (flagged) so pagination offsets stay stable.
 *      - No owner/admin, no tokens, no proxy. Pagination bounded by MAX_PAGE_SIZE.
 */
contract SocialInteractions {
    enum ContentType {
        Post,
        Bounty,
        Comment
    }

    struct Comment {
        ContentType contentType; // slot 0
        uint64 createdAt; // slot 0
        bool hidden; // slot 0
        address author; // slot 0
        uint256 contentId;
        uint256 threadRootId; // 0 for top-level comments
        uint256 replyToCommentId; // 0 for top-level comments
        string metadataURI;
    }

    struct CommentView {
        uint256 id;
        ContentType contentType;
        uint256 contentId;
        address author;
        string metadataURI;
        uint64 createdAt;
        bool hidden;
        uint256 threadRootId;
        uint256 replyToCommentId;
        uint256 likeCount;
        uint256 replyCount;
        uint256 totalReplies;
    }

    uint256 public constant MAX_METADATA_URI_LENGTH = 256;
    uint256 public constant MAX_PAGE_SIZE = 50;
    bytes private constant IPFS_PREFIX = "ipfs://";

    IInteractionsSocialRegistry public immutable socialRegistry;
    IInteractionsPostRegistry public immutable postRegistry;
    IInteractionsBountyEscrow public immutable bountyEscrow;

    uint256 private _commentCount;
    mapping(uint256 commentId => Comment) private _comments;
    mapping(bytes32 target => mapping(address account => bool)) private _liked;
    mapping(bytes32 target => uint256) private _likeCount;
    mapping(bytes32 content => uint256[] commentIds) private _topLevel;
    mapping(bytes32 content => uint256) private _activeComments;
    mapping(uint256 rootId => uint256[] replyIds) private _replies;
    mapping(uint256 rootId => uint256) private _activeReplies;

    event ContentLiked(ContentType indexed contentType, uint256 indexed contentId, address indexed account, uint256 likeCount);
    event ContentUnliked(ContentType indexed contentType, uint256 indexed contentId, address indexed account, uint256 likeCount);
    event CommentCreated(
        uint256 indexed commentId,
        ContentType contentType,
        uint256 indexed contentId,
        address indexed author,
        uint256 threadRootId,
        uint256 replyToCommentId,
        string metadataURI
    );
    event CommentHidden(uint256 indexed commentId, ContentType contentType, uint256 indexed contentId, address indexed author);

    error InvalidDependency();
    error ProfileRequired();
    error InvalidContent(ContentType contentType, uint256 contentId);
    error AlreadyLiked();
    error NotLiked();
    error InvalidMetadataURI();
    error InvalidParentComment(uint256 commentId);
    error CommentNotFound(uint256 commentId);
    error NotCommentAuthor(uint256 commentId);
    error CommentAlreadyHidden(uint256 commentId);

    constructor(address socialRegistry_, address postRegistry_, address bountyEscrow_) {
        if (socialRegistry_.code.length == 0 || postRegistry_.code.length == 0 || bountyEscrow_.code.length == 0) revert InvalidDependency();
        try IInteractionsSocialRegistry(socialRegistry_).hasProfile(address(0)) returns (bool) {} catch {
            revert InvalidDependency();
        }
        try IInteractionsPostRegistry(postRegistry_).postExists(0) returns (bool) {} catch {
            revert InvalidDependency();
        }
        try IInteractionsBountyEscrow(bountyEscrow_).bountyExists(0) returns (bool) {} catch {
            revert InvalidDependency();
        }
        socialRegistry = IInteractionsSocialRegistry(socialRegistry_);
        postRegistry = IInteractionsPostRegistry(postRegistry_);
        bountyEscrow = IInteractionsBountyEscrow(bountyEscrow_);
    }

    // ------------------------------------------------------------------ likes

    /// @notice Likes a post, bounty or visible comment (once per wallet).
    function likeContent(ContentType contentType, uint256 contentId) external {
        _requireProfile();
        if (!isInteractable(contentType, contentId)) revert InvalidContent(contentType, contentId);
        bytes32 key = targetKey(contentType, contentId);
        if (_liked[key][msg.sender]) revert AlreadyLiked();
        _liked[key][msg.sender] = true;
        uint256 count = ++_likeCount[key];
        emit ContentLiked(contentType, contentId, msg.sender, count);
    }

    /// @notice Removes the caller's like (allowed even if the target was hidden since).
    function unlikeContent(ContentType contentType, uint256 contentId) external {
        bytes32 key = targetKey(contentType, contentId);
        if (!_liked[key][msg.sender]) revert NotLiked();
        _liked[key][msg.sender] = false;
        uint256 count = --_likeCount[key]; // > 0 because the caller's like was counted
        emit ContentUnliked(contentType, contentId, msg.sender, count);
    }

    function hasLiked(ContentType contentType, uint256 contentId, address account) external view returns (bool) {
        return _liked[targetKey(contentType, contentId)][account];
    }

    function getLikeCount(ContentType contentType, uint256 contentId) external view returns (uint256) {
        return _likeCount[targetKey(contentType, contentId)];
    }

    /// @notice One-call engagement summary for a card (`account` may be zero).
    function getEngagement(ContentType contentType, uint256 contentId, address account)
        external
        view
        returns (uint256 likeCount, uint256 commentCount, bool liked)
    {
        bytes32 key = targetKey(contentType, contentId);
        likeCount = _likeCount[key];
        commentCount = contentType == ContentType.Comment ? _activeReplies[contentId] : _activeComments[key];
        liked = account != address(0) && _liked[key][account];
    }

    // --------------------------------------------------------------- comments

    /**
     * @notice Comments on a post/bounty, or replies when `parentCommentId != 0`.
     * @param contentType Post or Bounty (not Comment).
     * @param parentCommentId 0 for a top-level comment; otherwise a visible
     *        comment on the same content (replies to replies join its thread).
     */
    function createComment(ContentType contentType, uint256 contentId, string calldata metadataURI, uint256 parentCommentId)
        external
        returns (uint256 commentId)
    {
        _requireProfile();
        if (contentType == ContentType.Comment || !isInteractable(contentType, contentId)) revert InvalidContent(contentType, contentId);
        if (!isValidMetadataURI(metadataURI)) revert InvalidMetadataURI();

        uint256 rootId;
        if (parentCommentId != 0) {
            if (!commentExists(parentCommentId)) revert InvalidParentComment(parentCommentId);
            Comment storage parent = _comments[parentCommentId];
            if (parent.hidden || parent.contentType != contentType || parent.contentId != contentId) {
                revert InvalidParentComment(parentCommentId);
            }
            rootId = parent.threadRootId == 0 ? parentCommentId : parent.threadRootId;
        }

        unchecked {
            commentId = ++_commentCount;
        }
        _comments[commentId] = Comment({
            contentType: contentType,
            createdAt: uint64(block.timestamp),
            hidden: false,
            author: msg.sender,
            contentId: contentId,
            threadRootId: rootId,
            replyToCommentId: parentCommentId,
            metadataURI: metadataURI
        });
        bytes32 content = targetKey(contentType, contentId);
        unchecked {
            ++_activeComments[content];
        }
        if (rootId == 0) {
            _topLevel[content].push(commentId);
        } else {
            _replies[rootId].push(commentId);
            unchecked {
                ++_activeReplies[rootId];
            }
        }
        emit CommentCreated(commentId, contentType, contentId, msg.sender, rootId, parentCommentId, metadataURI);
    }

    /// @notice Hides the caller's own comment. Replies stay; the record stays on-chain.
    function hideComment(uint256 commentId) external {
        if (!commentExists(commentId)) revert CommentNotFound(commentId);
        Comment storage comment = _comments[commentId];
        if (comment.author != msg.sender) revert NotCommentAuthor(commentId);
        if (comment.hidden) revert CommentAlreadyHidden(commentId);
        comment.hidden = true;
        unchecked {
            --_activeComments[targetKey(comment.contentType, comment.contentId)];
            if (comment.threadRootId != 0) --_activeReplies[comment.threadRootId];
        }
        emit CommentHidden(commentId, comment.contentType, comment.contentId, msg.sender);
    }

    // ------------------------------------------------------------------ reads

    function commentExists(uint256 commentId) public view returns (bool) {
        return commentId != 0 && commentId <= _commentCount;
    }

    function getTotalCommentCount() external view returns (uint256) {
        return _commentCount;
    }

    function getComment(uint256 commentId) external view returns (CommentView memory) {
        if (!commentExists(commentId)) revert CommentNotFound(commentId);
        return _view(commentId);
    }

    /// @notice Active comments + replies on a post or bounty.
    function getCommentCount(ContentType contentType, uint256 contentId) external view returns (uint256) {
        return _activeComments[targetKey(contentType, contentId)];
    }

    /// @notice Top-level comments ever created on the content (incl. hidden).
    function getTopLevelCommentCount(ContentType contentType, uint256 contentId) external view returns (uint256) {
        return _topLevel[targetKey(contentType, contentId)].length;
    }

    /// @notice Active replies in a thread.
    function getReplyCount(uint256 rootCommentId) external view returns (uint256) {
        return _activeReplies[rootCommentId];
    }

    /// @notice Top-level comments, newest first (`offset` 0 = newest). Includes hidden (flagged).
    function getComments(ContentType contentType, uint256 contentId, uint256 offset, uint256 limit)
        external
        view
        returns (CommentView[] memory page)
    {
        uint256[] storage ids = _topLevel[targetKey(contentType, contentId)];
        uint256 total = ids.length;
        uint256 size = _pageSize(total, offset, limit);
        page = new CommentView[](size);
        for (uint256 i = 0; i < size; ) {
            page[i] = _view(ids[total - 1 - offset - i]);
            unchecked {
                ++i;
            }
        }
    }

    /// @notice Replies in a thread, oldest first. Includes hidden (flagged).
    function getReplies(uint256 rootCommentId, uint256 offset, uint256 limit) external view returns (CommentView[] memory page) {
        uint256[] storage ids = _replies[rootCommentId];
        uint256 size = _pageSize(ids.length, offset, limit);
        page = new CommentView[](size);
        for (uint256 i = 0; i < size; ) {
            page[i] = _view(ids[offset + i]);
            unchecked {
                ++i;
            }
        }
    }

    /// @notice True if the target exists and accepts new likes/comments.
    function isInteractable(ContentType contentType, uint256 contentId) public view returns (bool) {
        if (contentType == ContentType.Post) {
            return postRegistry.postExists(contentId) && !postRegistry.getPost(contentId).hidden;
        }
        if (contentType == ContentType.Bounty) return bountyEscrow.bountyExists(contentId);
        return commentExists(contentId) && !_comments[contentId].hidden;
    }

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

    function targetKey(ContentType contentType, uint256 contentId) public pure returns (bytes32) {
        return keccak256(abi.encode(contentType, contentId));
    }

    // --------------------------------------------------------------- internal

    function _requireProfile() private view {
        if (!socialRegistry.hasProfile(msg.sender)) revert ProfileRequired();
    }

    function _view(uint256 commentId) private view returns (CommentView memory) {
        Comment storage c = _comments[commentId];
        return CommentView({
            id: commentId,
            contentType: c.contentType,
            contentId: c.contentId,
            author: c.author,
            metadataURI: c.metadataURI,
            createdAt: c.createdAt,
            hidden: c.hidden,
            threadRootId: c.threadRootId,
            replyToCommentId: c.replyToCommentId,
            likeCount: _likeCount[targetKey(ContentType.Comment, commentId)],
            replyCount: _activeReplies[commentId],
            totalReplies: _replies[commentId].length
        });
    }

    function _pageSize(uint256 total, uint256 offset, uint256 limit) private pure returns (uint256) {
        if (offset >= total || limit == 0) return 0;
        uint256 size = limit > MAX_PAGE_SIZE ? MAX_PAGE_SIZE : limit;
        uint256 remaining = total - offset;
        return size > remaining ? remaining : size;
    }
}
