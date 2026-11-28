// Sources flattened with hardhat v2.30.0 https://hardhat.org

// SPDX-License-Identifier: MIT

// File contracts/PostRegistry.sol

// Original license: SPDX_License_Identifier: MIT
pragma solidity 0.8.24;

/// @notice Minimal read interface of the deployed ORBYT SocialRegistry.
interface ISocialRegistry {
    function hasProfile(address account) external view returns (bool);
}

/**
 * @title PostRegistry
 * @author ORBYT
 * @notice On-chain registry of ORBYT posts on Avalanche Fuji. Each post records
 *         its author (always `msg.sender`), a canonical `ipfs://` metadata URI,
 *         block timestamps and an active/hidden flag. Content lives on IPFS.
 * @dev Design notes:
 *      - Post IDs are sequential and start at `FIRST_POST_ID` (1). ID 0 never
 *        exists, so a zero/default value can't be mistaken for a post.
 *      - Only wallets with a profile in the configured SocialRegistry can
 *        publish. The registry address is a constructor argument and is checked
 *        to be a contract that answers `hasProfile`.
 *      - Only the author can update or hide a post. The author and `createdAt`
 *        never change. Hiding sets a flag only: the record and every IPFS copy
 *        stay public. Hidden posts can't be updated or un-hidden.
 *      - No owner/admin, no fees, no token dependency, no proxy.
 *      - Pagination is bounded (`MAX_PAGE_SIZE`) and newest-first. Listings
 *        include hidden posts with `hidden == true` so offsets stay stable;
 *        clients filter them out of normal views.
 *      - URI validation is format-only: it does not prove content exists,
 *        is pinned, is valid post JSON or is safe.
 */
contract PostRegistry {
    /// @notice A post as returned by view functions.
    struct PostView {
        uint256 id;
        address author;
        string metadataURI;
        uint64 createdAt;
        uint64 updatedAt;
        bool hidden;
    }

    struct Post {
        address author; // slot 0 (20 bytes)
        uint64 createdAt; // slot 0 (8 bytes)
        bool hidden; // slot 0 (1 byte)
        uint64 updatedAt; // slot 1
        string metadataURI; // slot 2
    }

    /// @notice First post ID ever assigned. IDs are sequential after it.
    uint256 public constant FIRST_POST_ID = 1;
    /// @notice Maximum metadata URI length in bytes.
    uint256 public constant MAX_METADATA_URI_LENGTH = 256;
    /// @notice Maximum number of posts returned by one paginated call.
    uint256 public constant MAX_PAGE_SIZE = 50;

    bytes private constant IPFS_PREFIX = "ipfs://";

    /// @notice SocialRegistry used to check that publishers have a profile.
    ISocialRegistry public immutable socialRegistry;

    uint256 private _postCount;
    mapping(uint256 postId => Post) private _posts;
    mapping(address author => uint256[] postIds) private _authorPosts;
    mapping(address author => uint256 count) private _authorActivePostCount;

    /// @notice Emitted when `author` publishes post `postId`.
    event PostCreated(uint256 indexed postId, address indexed author, string metadataURI, uint256 createdAt);
    /// @notice Emitted when `author` replaces the metadata URI of `postId`.
    event PostUpdated(uint256 indexed postId, address indexed author, string metadataURI, uint256 updatedAt);
    /// @notice Emitted when `author` hides `postId`.
    event PostHidden(uint256 indexed postId, address indexed author, uint256 hiddenAt);

    /// @notice The constructor's registry address is not a SocialRegistry.
    error InvalidRegistry();
    /// @notice The caller has no SocialRegistry profile.
    error ProfileRequired();
    /// @notice The metadata URI is empty, too long or not an `ipfs://` URI.
    error InvalidMetadataURI();
    /// @notice No post exists with this ID.
    error PostNotFound(uint256 postId);
    /// @notice The caller is not the post's author.
    error NotPostAuthor(uint256 postId);
    /// @notice The post is hidden and can't be changed.
    error PostIsHidden(uint256 postId);

    /**
     * @param socialRegistry_ Address of the deployed SocialRegistry. Must be a
     *        contract whose `hasProfile(address)` call succeeds.
     */
    constructor(address socialRegistry_) {
        if (socialRegistry_ == address(0) || socialRegistry_.code.length == 0) revert InvalidRegistry();
        try ISocialRegistry(socialRegistry_).hasProfile(address(0)) returns (bool) {
            // responds like a SocialRegistry
        } catch {
            revert InvalidRegistry();
        }
        socialRegistry = ISocialRegistry(socialRegistry_);
    }

    // ------------------------------------------------------------------ writes

    /**
     * @notice Publishes a post authored by `msg.sender`.
     * @param metadataURI Canonical `ipfs://` URI of the post metadata JSON.
     * @return postId The new post's ID.
     */
    function createPost(string calldata metadataURI) external returns (uint256 postId) {
        if (!socialRegistry.hasProfile(msg.sender)) revert ProfileRequired();
        if (!isValidMetadataURI(metadataURI)) revert InvalidMetadataURI();

        unchecked {
            postId = ++_postCount; // starts at FIRST_POST_ID (1)
        }
        _posts[postId] = Post({
            author: msg.sender,
            createdAt: uint64(block.timestamp),
            hidden: false,
            updatedAt: 0,
            metadataURI: metadataURI
        });
        _authorPosts[msg.sender].push(postId);
        unchecked {
            ++_authorActivePostCount[msg.sender];
        }

        emit PostCreated(postId, msg.sender, metadataURI, block.timestamp);
    }

    /**
     * @notice Replaces the metadata URI of the caller's post. The author and
     *         creation time are unchanged; `updatedAt` is set.
     */
    function updatePost(uint256 postId, string calldata metadataURI) external {
        Post storage post = _authoredPost(postId);
        if (post.hidden) revert PostIsHidden(postId);
        if (!isValidMetadataURI(metadataURI)) revert InvalidMetadataURI();

        post.metadataURI = metadataURI;
        post.updatedAt = uint64(block.timestamp);
        emit PostUpdated(postId, msg.sender, metadataURI, block.timestamp);
    }

    /**
     * @notice Hides the caller's post from normal listings. The record stays on
     *         chain (as `hidden`) and IPFS content is not removed.
     */
    function hidePost(uint256 postId) external {
        Post storage post = _authoredPost(postId);
        if (post.hidden) revert PostIsHidden(postId);

        post.hidden = true;
        unchecked {
            --_authorActivePostCount[msg.sender];
        }
        emit PostHidden(postId, msg.sender, block.timestamp);
    }

    // ------------------------------------------------------------------- reads

    /// @notice True if `postId` was ever created (hidden posts still exist).
    function postExists(uint256 postId) public view returns (bool) {
        return postId >= FIRST_POST_ID && postId <= _postCount;
    }

    /// @notice Returns post `postId`. Reverts `PostNotFound` if it doesn't exist.
    function getPost(uint256 postId) external view returns (PostView memory) {
        if (!postExists(postId)) revert PostNotFound(postId);
        return _view(postId);
    }

    /// @notice Total posts ever created (including hidden). Also the latest post ID.
    function getPostCount() external view returns (uint256) {
        return _postCount;
    }

    /// @notice Posts ever created by `author` (including hidden).
    function getAuthorPostCount(address author) external view returns (uint256) {
        return _authorPosts[author].length;
    }

    /// @notice Posts by `author` that are not hidden.
    function getAuthorActivePostCount(address author) external view returns (uint256) {
        return _authorActivePostCount[author];
    }

    /**
     * @notice Page of `author`'s posts, newest first. `offset` 0 is the newest.
     *         Returns at most `min(limit, MAX_PAGE_SIZE)` items and an empty
     *         array when `offset` is past the end. Includes hidden posts.
     */
    function getAuthorPosts(address author, uint256 offset, uint256 limit) external view returns (PostView[] memory page) {
        uint256[] storage ids = _authorPosts[author];
        uint256 total = ids.length;
        uint256 size = _pageSize(total, offset, limit);
        page = new PostView[](size);
        for (uint256 i = 0; i < size; ) {
            page[i] = _view(ids[total - 1 - offset - i]);
            unchecked {
                ++i;
            }
        }
    }

    /**
     * @notice Page of all posts, newest first (highest ID first). `offset` 0 is
     *         the latest post. Same bounds as `getAuthorPosts`. Includes hidden posts.
     */
    function getRecentPosts(uint256 offset, uint256 limit) external view returns (PostView[] memory page) {
        uint256 total = _postCount;
        uint256 size = _pageSize(total, offset, limit);
        page = new PostView[](size);
        for (uint256 i = 0; i < size; ) {
            page[i] = _view(total - offset - i);
            unchecked {
                ++i;
            }
        }
    }

    /**
     * @notice True if `uri` starts with `ipfs://`, has content after the
     *         prefix, is at most 256 bytes and contains only printable,
     *         non-space ASCII. Empty URIs are invalid for posts.
     */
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

    function _authoredPost(uint256 postId) private view returns (Post storage post) {
        if (!postExists(postId)) revert PostNotFound(postId);
        post = _posts[postId];
        if (post.author != msg.sender) revert NotPostAuthor(postId);
    }

    function _view(uint256 postId) private view returns (PostView memory) {
        Post storage post = _posts[postId];
        return PostView({
            id: postId,
            author: post.author,
            metadataURI: post.metadataURI,
            createdAt: post.createdAt,
            updatedAt: post.updatedAt,
            hidden: post.hidden
        });
    }

    function _pageSize(uint256 total, uint256 offset, uint256 limit) private pure returns (uint256) {
        if (offset >= total || limit == 0) return 0;
        uint256 size = limit > MAX_PAGE_SIZE ? MAX_PAGE_SIZE : limit;
        uint256 remaining = total - offset;
        return size > remaining ? remaining : size;
    }
}
