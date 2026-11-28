// Sources flattened with hardhat v2.30.0 https://hardhat.org

// SPDX-License-Identifier: MIT

// File contracts/SocialRegistry.sol

// Original license: SPDX_License_Identifier: MIT
pragma solidity 0.8.24;

/**
 * @title SocialRegistry
 * @author ORBYT
 * @notice On-chain identity registry for ORBYT on Avalanche Fuji: one profile
 *         per wallet, one wallet per username, owner-controlled metadata URI.
 * @dev Design notes:
 *      - The caller (`msg.sender`) is always the profile owner; nobody can
 *        register or edit on behalf of another wallet.
 *      - Usernames are canonical (3-24 chars of `a-z`, `0-9`, `_`), validated
 *        on-chain, unique, and immutable once registered.
 *      - No owner/admin, no fees, no token dependency, no upgrade proxy, no
 *        username reassignment. Registration is first-come, first-served; this
 *        does NOT prevent squatting, front-running or one person holding many
 *        wallets (no Sybil resistance).
 *      - Metadata URI is optional (empty) or an `ipfs://` reference of at most
 *        `MAX_METADATA_URI_LENGTH` printable ASCII bytes. Format validation
 *        does not prove the referenced content exists or is safe.
 */
contract SocialRegistry {
    /// @notice A registered profile. `exists` distinguishes "no profile" from empty fields.
    struct Profile {
        string username;
        string metadataURI;
        uint64 registeredAt;
        bool exists;
    }

    /// @notice Minimum username length in bytes.
    uint256 public constant MIN_USERNAME_LENGTH = 3;
    /// @notice Maximum username length in bytes.
    uint256 public constant MAX_USERNAME_LENGTH = 24;
    /// @notice Maximum metadata URI length in bytes.
    uint256 public constant MAX_METADATA_URI_LENGTH = 256;

    bytes private constant IPFS_PREFIX = "ipfs://";

    mapping(address account => Profile) private _profiles;
    mapping(bytes32 usernameHash => address account) private _ownerOfUsername;

    /// @notice Emitted when `account` registers `username`.
    /// @param account Profile owner (indexed).
    /// @param usernameHash keccak256 of the username bytes (indexed, for lookups).
    /// @param username The registered username.
    /// @param metadataURI Initial metadata URI (may be empty).
    /// @param registeredAt Block timestamp of registration.
    event ProfileRegistered(
        address indexed account,
        bytes32 indexed usernameHash,
        string username,
        string metadataURI,
        uint256 registeredAt
    );

    /// @notice Emitted when `account` changes its metadata URI.
    event ProfileMetadataUpdated(address indexed account, string metadataURI);

    /// @notice The caller already owns a profile.
    error AlreadyRegistered();
    /// @notice The username is already owned by another wallet.
    error UsernameTaken();
    /// @notice The username does not match the canonical format.
    error InvalidUsername();
    /// @notice The caller has no profile.
    error NotRegistered();
    /// @notice The metadata URI is too long or not an `ipfs://` URI.
    error InvalidMetadataURI();

    /**
     * @notice Registers a profile for `msg.sender`.
     * @param username Canonical username (3-24 chars, `a-z`, `0-9`, `_`).
     * @param metadataURI Empty, or an `ipfs://` URI (max 256 bytes).
     */
    function registerProfile(string calldata username, string calldata metadataURI) external {
        if (_profiles[msg.sender].exists) revert AlreadyRegistered();
        if (!isValidUsername(username)) revert InvalidUsername();
        if (!isValidMetadataURI(metadataURI)) revert InvalidMetadataURI();

        bytes32 key = keccak256(bytes(username));
        if (_ownerOfUsername[key] != address(0)) revert UsernameTaken();

        _ownerOfUsername[key] = msg.sender;
        _profiles[msg.sender] = Profile({
            username: username,
            metadataURI: metadataURI,
            registeredAt: uint64(block.timestamp),
            exists: true
        });

        emit ProfileRegistered(msg.sender, key, username, metadataURI, block.timestamp);
    }

    /**
     * @notice Replaces the caller's metadata URI (username and timestamp unchanged).
     * @param metadataURI Empty, or an `ipfs://` URI (max 256 bytes).
     */
    function updateProfileMetadata(string calldata metadataURI) external {
        Profile storage profile = _profiles[msg.sender];
        if (!profile.exists) revert NotRegistered();
        if (!isValidMetadataURI(metadataURI)) revert InvalidMetadataURI();

        profile.metadataURI = metadataURI;
        emit ProfileMetadataUpdated(msg.sender, metadataURI);
    }

    /**
     * @notice Returns the profile of `account` (`exists == false` if none).
     */
    function getProfile(address account) external view returns (Profile memory) {
        return _profiles[account];
    }

    /**
     * @notice Returns the wallet owning `username`, or the zero address.
     */
    function getAddressByUsername(string calldata username) external view returns (address) {
        return _ownerOfUsername[keccak256(bytes(username))];
    }

    /// @notice True if `account` has registered a profile.
    function hasProfile(address account) external view returns (bool) {
        return _profiles[account].exists;
    }

    /// @notice True if `username` is valid and not yet registered.
    function isUsernameAvailable(string calldata username) external view returns (bool) {
        return isValidUsername(username) && _ownerOfUsername[keccak256(bytes(username))] == address(0);
    }

    /// @notice True if `username` is 3-24 bytes of `a-z`, `0-9` or `_`.
    function isValidUsername(string calldata username) public pure returns (bool) {
        bytes calldata b = bytes(username);
        if (b.length < MIN_USERNAME_LENGTH || b.length > MAX_USERNAME_LENGTH) return false;
        for (uint256 i = 0; i < b.length; ) {
            bytes1 c = b[i];
            bool ok = (c >= 0x61 && c <= 0x7a) || (c >= 0x30 && c <= 0x39) || c == 0x5f;
            if (!ok) return false;
            unchecked {
                ++i;
            }
        }
        return true;
    }

    /**
     * @notice True if `uri` is empty, or starts with `ipfs://`, has content after
     *         the prefix, is at most 256 bytes and contains only printable,
     *         non-space ASCII.
     */
    function isValidMetadataURI(string calldata uri) public pure returns (bool) {
        bytes calldata b = bytes(uri);
        if (b.length == 0) return true;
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
}
