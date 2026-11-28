// Sources flattened with hardhat v2.30.0 https://hardhat.org

// SPDX-License-Identifier: MIT

// File @openzeppelin/contracts/utils/introspection/IERC165.sol@v5.6.1

// Original license: SPDX_License_Identifier: MIT
// OpenZeppelin Contracts (last updated v5.4.0) (utils/introspection/IERC165.sol)

pragma solidity >=0.4.16;

/**
 * @dev Interface of the ERC-165 standard, as defined in the
 * https://eips.ethereum.org/EIPS/eip-165[ERC].
 *
 * Implementers can declare support of contract interfaces, which can then be
 * queried by others ({ERC165Checker}).
 *
 * For an implementation, see {ERC165}.
 */
interface IERC165 {
    /**
     * @dev Returns true if this contract implements the interface defined by
     * `interfaceId`. See the corresponding
     * https://eips.ethereum.org/EIPS/eip-165#how-interfaces-are-identified[ERC section]
     * to learn more about how these ids are created.
     *
     * This function call must use less than 30 000 gas.
     */
    function supportsInterface(bytes4 interfaceId) external view returns (bool);
}


// File @openzeppelin/contracts/interfaces/IERC165.sol@v5.6.1

// Original license: SPDX_License_Identifier: MIT
// OpenZeppelin Contracts (last updated v5.4.0) (interfaces/IERC165.sol)

pragma solidity >=0.4.16;


// File @openzeppelin/contracts/token/ERC20/IERC20.sol@v5.6.1

// Original license: SPDX_License_Identifier: MIT
// OpenZeppelin Contracts (last updated v5.4.0) (token/ERC20/IERC20.sol)

pragma solidity >=0.4.16;

/**
 * @dev Interface of the ERC-20 standard as defined in the ERC.
 */
interface IERC20 {
    /**
     * @dev Emitted when `value` tokens are moved from one account (`from`) to
     * another (`to`).
     *
     * Note that `value` may be zero.
     */
    event Transfer(address indexed from, address indexed to, uint256 value);

    /**
     * @dev Emitted when the allowance of a `spender` for an `owner` is set by
     * a call to {approve}. `value` is the new allowance.
     */
    event Approval(address indexed owner, address indexed spender, uint256 value);

    /**
     * @dev Returns the value of tokens in existence.
     */
    function totalSupply() external view returns (uint256);

    /**
     * @dev Returns the value of tokens owned by `account`.
     */
    function balanceOf(address account) external view returns (uint256);

    /**
     * @dev Moves a `value` amount of tokens from the caller's account to `to`.
     *
     * Returns a boolean value indicating whether the operation succeeded.
     *
     * Emits a {Transfer} event.
     */
    function transfer(address to, uint256 value) external returns (bool);

    /**
     * @dev Returns the remaining number of tokens that `spender` will be
     * allowed to spend on behalf of `owner` through {transferFrom}. This is
     * zero by default.
     *
     * This value changes when {approve} or {transferFrom} are called.
     */
    function allowance(address owner, address spender) external view returns (uint256);

    /**
     * @dev Sets a `value` amount of tokens as the allowance of `spender` over the
     * caller's tokens.
     *
     * Returns a boolean value indicating whether the operation succeeded.
     *
     * IMPORTANT: Beware that changing an allowance with this method brings the risk
     * that someone may use both the old and the new allowance by unfortunate
     * transaction ordering. One possible solution to mitigate this race
     * condition is to first reduce the spender's allowance to 0 and set the
     * desired value afterwards:
     * https://github.com/ethereum/EIPs/issues/20#issuecomment-263524729
     *
     * Emits an {Approval} event.
     */
    function approve(address spender, uint256 value) external returns (bool);

    /**
     * @dev Moves a `value` amount of tokens from `from` to `to` using the
     * allowance mechanism. `value` is then deducted from the caller's
     * allowance.
     *
     * Returns a boolean value indicating whether the operation succeeded.
     *
     * Emits a {Transfer} event.
     */
    function transferFrom(address from, address to, uint256 value) external returns (bool);
}


// File @openzeppelin/contracts/interfaces/IERC20.sol@v5.6.1

// Original license: SPDX_License_Identifier: MIT
// OpenZeppelin Contracts (last updated v5.4.0) (interfaces/IERC20.sol)

pragma solidity >=0.4.16;


// File @openzeppelin/contracts/interfaces/IERC1363.sol@v5.6.1

// Original license: SPDX_License_Identifier: MIT
// OpenZeppelin Contracts (last updated v5.4.0) (interfaces/IERC1363.sol)

pragma solidity >=0.6.2;


/**
 * @title IERC1363
 * @dev Interface of the ERC-1363 standard as defined in the https://eips.ethereum.org/EIPS/eip-1363[ERC-1363].
 *
 * Defines an extension interface for ERC-20 tokens that supports executing code on a recipient contract
 * after `transfer` or `transferFrom`, or code on a spender contract after `approve`, in a single transaction.
 */
interface IERC1363 is IERC20, IERC165 {
    /*
     * Note: the ERC-165 identifier for this interface is 0xb0202a11.
     * 0xb0202a11 ===
     *   bytes4(keccak256('transferAndCall(address,uint256)')) ^
     *   bytes4(keccak256('transferAndCall(address,uint256,bytes)')) ^
     *   bytes4(keccak256('transferFromAndCall(address,address,uint256)')) ^
     *   bytes4(keccak256('transferFromAndCall(address,address,uint256,bytes)')) ^
     *   bytes4(keccak256('approveAndCall(address,uint256)')) ^
     *   bytes4(keccak256('approveAndCall(address,uint256,bytes)'))
     */

    /**
     * @dev Moves a `value` amount of tokens from the caller's account to `to`
     * and then calls {IERC1363Receiver-onTransferReceived} on `to`.
     * @param to The address which you want to transfer to.
     * @param value The amount of tokens to be transferred.
     * @return A boolean value indicating whether the operation succeeded unless throwing.
     */
    function transferAndCall(address to, uint256 value) external returns (bool);

    /**
     * @dev Moves a `value` amount of tokens from the caller's account to `to`
     * and then calls {IERC1363Receiver-onTransferReceived} on `to`.
     * @param to The address which you want to transfer to.
     * @param value The amount of tokens to be transferred.
     * @param data Additional data with no specified format, sent in call to `to`.
     * @return A boolean value indicating whether the operation succeeded unless throwing.
     */
    function transferAndCall(address to, uint256 value, bytes calldata data) external returns (bool);

    /**
     * @dev Moves a `value` amount of tokens from `from` to `to` using the allowance mechanism
     * and then calls {IERC1363Receiver-onTransferReceived} on `to`.
     * @param from The address which you want to send tokens from.
     * @param to The address which you want to transfer to.
     * @param value The amount of tokens to be transferred.
     * @return A boolean value indicating whether the operation succeeded unless throwing.
     */
    function transferFromAndCall(address from, address to, uint256 value) external returns (bool);

    /**
     * @dev Moves a `value` amount of tokens from `from` to `to` using the allowance mechanism
     * and then calls {IERC1363Receiver-onTransferReceived} on `to`.
     * @param from The address which you want to send tokens from.
     * @param to The address which you want to transfer to.
     * @param value The amount of tokens to be transferred.
     * @param data Additional data with no specified format, sent in call to `to`.
     * @return A boolean value indicating whether the operation succeeded unless throwing.
     */
    function transferFromAndCall(address from, address to, uint256 value, bytes calldata data) external returns (bool);

    /**
     * @dev Sets a `value` amount of tokens as the allowance of `spender` over the
     * caller's tokens and then calls {IERC1363Spender-onApprovalReceived} on `spender`.
     * @param spender The address which will spend the funds.
     * @param value The amount of tokens to be spent.
     * @return A boolean value indicating whether the operation succeeded unless throwing.
     */
    function approveAndCall(address spender, uint256 value) external returns (bool);

    /**
     * @dev Sets a `value` amount of tokens as the allowance of `spender` over the
     * caller's tokens and then calls {IERC1363Spender-onApprovalReceived} on `spender`.
     * @param spender The address which will spend the funds.
     * @param value The amount of tokens to be spent.
     * @param data Additional data with no specified format, sent in call to `spender`.
     * @return A boolean value indicating whether the operation succeeded unless throwing.
     */
    function approveAndCall(address spender, uint256 value, bytes calldata data) external returns (bool);
}


// File @openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol@v5.6.1

// Original license: SPDX_License_Identifier: MIT
// OpenZeppelin Contracts (last updated v5.5.0) (token/ERC20/utils/SafeERC20.sol)

pragma solidity ^0.8.20;


/**
 * @title SafeERC20
 * @dev Wrappers around ERC-20 operations that throw on failure (when the token
 * contract returns false). Tokens that return no value (and instead revert or
 * throw on failure) are also supported, non-reverting calls are assumed to be
 * successful.
 * To use this library you can add a `using SafeERC20 for IERC20;` statement to your contract,
 * which allows you to call the safe operations as `token.safeTransfer(...)`, etc.
 */
library SafeERC20 {
    /**
     * @dev An operation with an ERC-20 token failed.
     */
    error SafeERC20FailedOperation(address token);

    /**
     * @dev Indicates a failed `decreaseAllowance` request.
     */
    error SafeERC20FailedDecreaseAllowance(address spender, uint256 currentAllowance, uint256 requestedDecrease);

    /**
     * @dev Transfer `value` amount of `token` from the calling contract to `to`. If `token` returns no value,
     * non-reverting calls are assumed to be successful.
     */
    function safeTransfer(IERC20 token, address to, uint256 value) internal {
        if (!_safeTransfer(token, to, value, true)) {
            revert SafeERC20FailedOperation(address(token));
        }
    }

    /**
     * @dev Transfer `value` amount of `token` from `from` to `to`, spending the approval given by `from` to the
     * calling contract. If `token` returns no value, non-reverting calls are assumed to be successful.
     */
    function safeTransferFrom(IERC20 token, address from, address to, uint256 value) internal {
        if (!_safeTransferFrom(token, from, to, value, true)) {
            revert SafeERC20FailedOperation(address(token));
        }
    }

    /**
     * @dev Variant of {safeTransfer} that returns a bool instead of reverting if the operation is not successful.
     */
    function trySafeTransfer(IERC20 token, address to, uint256 value) internal returns (bool) {
        return _safeTransfer(token, to, value, false);
    }

    /**
     * @dev Variant of {safeTransferFrom} that returns a bool instead of reverting if the operation is not successful.
     */
    function trySafeTransferFrom(IERC20 token, address from, address to, uint256 value) internal returns (bool) {
        return _safeTransferFrom(token, from, to, value, false);
    }

    /**
     * @dev Increase the calling contract's allowance toward `spender` by `value`. If `token` returns no value,
     * non-reverting calls are assumed to be successful.
     *
     * IMPORTANT: If the token implements ERC-7674 (ERC-20 with temporary allowance), and if the "client"
     * smart contract uses ERC-7674 to set temporary allowances, then the "client" smart contract should avoid using
     * this function. Performing a {safeIncreaseAllowance} or {safeDecreaseAllowance} operation on a token contract
     * that has a non-zero temporary allowance (for that particular owner-spender) will result in unexpected behavior.
     */
    function safeIncreaseAllowance(IERC20 token, address spender, uint256 value) internal {
        uint256 oldAllowance = token.allowance(address(this), spender);
        forceApprove(token, spender, oldAllowance + value);
    }

    /**
     * @dev Decrease the calling contract's allowance toward `spender` by `requestedDecrease`. If `token` returns no
     * value, non-reverting calls are assumed to be successful.
     *
     * IMPORTANT: If the token implements ERC-7674 (ERC-20 with temporary allowance), and if the "client"
     * smart contract uses ERC-7674 to set temporary allowances, then the "client" smart contract should avoid using
     * this function. Performing a {safeIncreaseAllowance} or {safeDecreaseAllowance} operation on a token contract
     * that has a non-zero temporary allowance (for that particular owner-spender) will result in unexpected behavior.
     */
    function safeDecreaseAllowance(IERC20 token, address spender, uint256 requestedDecrease) internal {
        unchecked {
            uint256 currentAllowance = token.allowance(address(this), spender);
            if (currentAllowance < requestedDecrease) {
                revert SafeERC20FailedDecreaseAllowance(spender, currentAllowance, requestedDecrease);
            }
            forceApprove(token, spender, currentAllowance - requestedDecrease);
        }
    }

    /**
     * @dev Set the calling contract's allowance toward `spender` to `value`. If `token` returns no value,
     * non-reverting calls are assumed to be successful. Meant to be used with tokens that require the approval
     * to be set to zero before setting it to a non-zero value, such as USDT.
     *
     * NOTE: If the token implements ERC-7674, this function will not modify any temporary allowance. This function
     * only sets the "standard" allowance. Any temporary allowance will remain active, in addition to the value being
     * set here.
     */
    function forceApprove(IERC20 token, address spender, uint256 value) internal {
        if (!_safeApprove(token, spender, value, false)) {
            if (!_safeApprove(token, spender, 0, true)) revert SafeERC20FailedOperation(address(token));
            if (!_safeApprove(token, spender, value, true)) revert SafeERC20FailedOperation(address(token));
        }
    }

    /**
     * @dev Performs an {ERC1363} transferAndCall, with a fallback to the simple {ERC20} transfer if the target has no
     * code. This can be used to implement an {ERC721}-like safe transfer that relies on {ERC1363} checks when
     * targeting contracts.
     *
     * Reverts if the returned value is other than `true`.
     */
    function transferAndCallRelaxed(IERC1363 token, address to, uint256 value, bytes memory data) internal {
        if (to.code.length == 0) {
            safeTransfer(token, to, value);
        } else if (!token.transferAndCall(to, value, data)) {
            revert SafeERC20FailedOperation(address(token));
        }
    }

    /**
     * @dev Performs an {ERC1363} transferFromAndCall, with a fallback to the simple {ERC20} transferFrom if the target
     * has no code. This can be used to implement an {ERC721}-like safe transfer that relies on {ERC1363} checks when
     * targeting contracts.
     *
     * Reverts if the returned value is other than `true`.
     */
    function transferFromAndCallRelaxed(
        IERC1363 token,
        address from,
        address to,
        uint256 value,
        bytes memory data
    ) internal {
        if (to.code.length == 0) {
            safeTransferFrom(token, from, to, value);
        } else if (!token.transferFromAndCall(from, to, value, data)) {
            revert SafeERC20FailedOperation(address(token));
        }
    }

    /**
     * @dev Performs an {ERC1363} approveAndCall, with a fallback to the simple {ERC20} approve if the target has no
     * code. This can be used to implement an {ERC721}-like safe transfer that rely on {ERC1363} checks when
     * targeting contracts.
     *
     * NOTE: When the recipient address (`to`) has no code (i.e. is an EOA), this function behaves as {forceApprove}.
     * Oppositely, when the recipient address (`to`) has code, this function only attempts to call {ERC1363-approveAndCall}
     * once without retrying, and relies on the returned value to be true.
     *
     * Reverts if the returned value is other than `true`.
     */
    function approveAndCallRelaxed(IERC1363 token, address to, uint256 value, bytes memory data) internal {
        if (to.code.length == 0) {
            forceApprove(token, to, value);
        } else if (!token.approveAndCall(to, value, data)) {
            revert SafeERC20FailedOperation(address(token));
        }
    }

    /**
     * @dev Imitates a Solidity `token.transfer(to, value)` call, relaxing the requirement on the return value: the
     * return value is optional (but if data is returned, it must not be false).
     *
     * @param token The token targeted by the call.
     * @param to The recipient of the tokens
     * @param value The amount of token to transfer
     * @param bubble Behavior switch if the transfer call reverts: bubble the revert reason or return a false boolean.
     */
    function _safeTransfer(IERC20 token, address to, uint256 value, bool bubble) private returns (bool success) {
        bytes4 selector = IERC20.transfer.selector;

        assembly ("memory-safe") {
            let fmp := mload(0x40)
            mstore(0x00, selector)
            mstore(0x04, and(to, shr(96, not(0))))
            mstore(0x24, value)
            success := call(gas(), token, 0, 0x00, 0x44, 0x00, 0x20)
            // if call success and return is true, all is good.
            // otherwise (not success or return is not true), we need to perform further checks
            if iszero(and(success, eq(mload(0x00), 1))) {
                // if the call was a failure and bubble is enabled, bubble the error
                if and(iszero(success), bubble) {
                    returndatacopy(fmp, 0x00, returndatasize())
                    revert(fmp, returndatasize())
                }
                // if the return value is not true, then the call is only successful if:
                // - the token address has code
                // - the returndata is empty
                success := and(success, and(iszero(returndatasize()), gt(extcodesize(token), 0)))
            }
            mstore(0x40, fmp)
        }
    }

    /**
     * @dev Imitates a Solidity `token.transferFrom(from, to, value)` call, relaxing the requirement on the return
     * value: the return value is optional (but if data is returned, it must not be false).
     *
     * @param token The token targeted by the call.
     * @param from The sender of the tokens
     * @param to The recipient of the tokens
     * @param value The amount of token to transfer
     * @param bubble Behavior switch if the transfer call reverts: bubble the revert reason or return a false boolean.
     */
    function _safeTransferFrom(
        IERC20 token,
        address from,
        address to,
        uint256 value,
        bool bubble
    ) private returns (bool success) {
        bytes4 selector = IERC20.transferFrom.selector;

        assembly ("memory-safe") {
            let fmp := mload(0x40)
            mstore(0x00, selector)
            mstore(0x04, and(from, shr(96, not(0))))
            mstore(0x24, and(to, shr(96, not(0))))
            mstore(0x44, value)
            success := call(gas(), token, 0, 0x00, 0x64, 0x00, 0x20)
            // if call success and return is true, all is good.
            // otherwise (not success or return is not true), we need to perform further checks
            if iszero(and(success, eq(mload(0x00), 1))) {
                // if the call was a failure and bubble is enabled, bubble the error
                if and(iszero(success), bubble) {
                    returndatacopy(fmp, 0x00, returndatasize())
                    revert(fmp, returndatasize())
                }
                // if the return value is not true, then the call is only successful if:
                // - the token address has code
                // - the returndata is empty
                success := and(success, and(iszero(returndatasize()), gt(extcodesize(token), 0)))
            }
            mstore(0x40, fmp)
            mstore(0x60, 0)
        }
    }

    /**
     * @dev Imitates a Solidity `token.approve(spender, value)` call, relaxing the requirement on the return value:
     * the return value is optional (but if data is returned, it must not be false).
     *
     * @param token The token targeted by the call.
     * @param spender The spender of the tokens
     * @param value The amount of token to transfer
     * @param bubble Behavior switch if the transfer call reverts: bubble the revert reason or return a false boolean.
     */
    function _safeApprove(IERC20 token, address spender, uint256 value, bool bubble) private returns (bool success) {
        bytes4 selector = IERC20.approve.selector;

        assembly ("memory-safe") {
            let fmp := mload(0x40)
            mstore(0x00, selector)
            mstore(0x04, and(spender, shr(96, not(0))))
            mstore(0x24, value)
            success := call(gas(), token, 0, 0x00, 0x44, 0x00, 0x20)
            // if call success and return is true, all is good.
            // otherwise (not success or return is not true), we need to perform further checks
            if iszero(and(success, eq(mload(0x00), 1))) {
                // if the call was a failure and bubble is enabled, bubble the error
                if and(iszero(success), bubble) {
                    returndatacopy(fmp, 0x00, returndatasize())
                    revert(fmp, returndatasize())
                }
                // if the return value is not true, then the call is only successful if:
                // - the token address has code
                // - the returndata is empty
                success := and(success, and(iszero(returndatasize()), gt(extcodesize(token), 0)))
            }
            mstore(0x40, fmp)
        }
    }
}


// File @openzeppelin/contracts/utils/StorageSlot.sol@v5.6.1

// Original license: SPDX_License_Identifier: MIT
// OpenZeppelin Contracts (last updated v5.1.0) (utils/StorageSlot.sol)
// This file was procedurally generated from scripts/generate/templates/StorageSlot.js.

pragma solidity ^0.8.20;

/**
 * @dev Library for reading and writing primitive types to specific storage slots.
 *
 * Storage slots are often used to avoid storage conflict when dealing with upgradeable contracts.
 * This library helps with reading and writing to such slots without the need for inline assembly.
 *
 * The functions in this library return Slot structs that contain a `value` member that can be used to read or write.
 *
 * Example usage to set ERC-1967 implementation slot:
 * ```solidity
 * contract ERC1967 {
 *     // Define the slot. Alternatively, use the SlotDerivation library to derive the slot.
 *     bytes32 internal constant _IMPLEMENTATION_SLOT = 0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc;
 *
 *     function _getImplementation() internal view returns (address) {
 *         return StorageSlot.getAddressSlot(_IMPLEMENTATION_SLOT).value;
 *     }
 *
 *     function _setImplementation(address newImplementation) internal {
 *         require(newImplementation.code.length > 0);
 *         StorageSlot.getAddressSlot(_IMPLEMENTATION_SLOT).value = newImplementation;
 *     }
 * }
 * ```
 *
 * TIP: Consider using this library along with {SlotDerivation}.
 */
library StorageSlot {
    struct AddressSlot {
        address value;
    }

    struct BooleanSlot {
        bool value;
    }

    struct Bytes32Slot {
        bytes32 value;
    }

    struct Uint256Slot {
        uint256 value;
    }

    struct Int256Slot {
        int256 value;
    }

    struct StringSlot {
        string value;
    }

    struct BytesSlot {
        bytes value;
    }

    /**
     * @dev Returns an `AddressSlot` with member `value` located at `slot`.
     */
    function getAddressSlot(bytes32 slot) internal pure returns (AddressSlot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns a `BooleanSlot` with member `value` located at `slot`.
     */
    function getBooleanSlot(bytes32 slot) internal pure returns (BooleanSlot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns a `Bytes32Slot` with member `value` located at `slot`.
     */
    function getBytes32Slot(bytes32 slot) internal pure returns (Bytes32Slot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns a `Uint256Slot` with member `value` located at `slot`.
     */
    function getUint256Slot(bytes32 slot) internal pure returns (Uint256Slot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns a `Int256Slot` with member `value` located at `slot`.
     */
    function getInt256Slot(bytes32 slot) internal pure returns (Int256Slot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns a `StringSlot` with member `value` located at `slot`.
     */
    function getStringSlot(bytes32 slot) internal pure returns (StringSlot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns an `StringSlot` representation of the string storage pointer `store`.
     */
    function getStringSlot(string storage store) internal pure returns (StringSlot storage r) {
        assembly ("memory-safe") {
            r.slot := store.slot
        }
    }

    /**
     * @dev Returns a `BytesSlot` with member `value` located at `slot`.
     */
    function getBytesSlot(bytes32 slot) internal pure returns (BytesSlot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns an `BytesSlot` representation of the bytes storage pointer `store`.
     */
    function getBytesSlot(bytes storage store) internal pure returns (BytesSlot storage r) {
        assembly ("memory-safe") {
            r.slot := store.slot
        }
    }
}


// File @openzeppelin/contracts/utils/ReentrancyGuard.sol@v5.6.1

// Original license: SPDX_License_Identifier: MIT
// OpenZeppelin Contracts (last updated v5.5.0) (utils/ReentrancyGuard.sol)

pragma solidity ^0.8.20;

/**
 * @dev Contract module that helps prevent reentrant calls to a function.
 *
 * Inheriting from `ReentrancyGuard` will make the {nonReentrant} modifier
 * available, which can be applied to functions to make sure there are no nested
 * (reentrant) calls to them.
 *
 * Note that because there is a single `nonReentrant` guard, functions marked as
 * `nonReentrant` may not call one another. This can be worked around by making
 * those functions `private`, and then adding `external` `nonReentrant` entry
 * points to them.
 *
 * TIP: If EIP-1153 (transient storage) is available on the chain you're deploying at,
 * consider using {ReentrancyGuardTransient} instead.
 *
 * TIP: If you would like to learn more about reentrancy and alternative ways
 * to protect against it, check out our blog post
 * https://blog.openzeppelin.com/reentrancy-after-istanbul/[Reentrancy After Istanbul].
 *
 * IMPORTANT: Deprecated. This storage-based reentrancy guard will be removed and replaced
 * by the {ReentrancyGuardTransient} variant in v6.0.
 *
 * @custom:stateless
 */
abstract contract ReentrancyGuard {
    using StorageSlot for bytes32;

    // keccak256(abi.encode(uint256(keccak256("openzeppelin.storage.ReentrancyGuard")) - 1)) & ~bytes32(uint256(0xff))
    bytes32 private constant REENTRANCY_GUARD_STORAGE =
        0x9b779b17422d0df92223018b32b4d1fa46e071723d6817e2486d003becc55f00;

    // Booleans are more expensive than uint256 or any type that takes up a full
    // word because each write operation emits an extra SLOAD to first read the
    // slot's contents, replace the bits taken up by the boolean, and then write
    // back. This is the compiler's defense against contract upgrades and
    // pointer aliasing, and it cannot be disabled.

    // The values being non-zero value makes deployment a bit more expensive,
    // but in exchange the refund on every call to nonReentrant will be lower in
    // amount. Since refunds are capped to a percentage of the total
    // transaction's gas, it is best to keep them low in cases like this one, to
    // increase the likelihood of the full refund coming into effect.
    uint256 private constant NOT_ENTERED = 1;
    uint256 private constant ENTERED = 2;

    /**
     * @dev Unauthorized reentrant call.
     */
    error ReentrancyGuardReentrantCall();

    constructor() {
        _reentrancyGuardStorageSlot().getUint256Slot().value = NOT_ENTERED;
    }

    /**
     * @dev Prevents a contract from calling itself, directly or indirectly.
     * Calling a `nonReentrant` function from another `nonReentrant`
     * function is not supported. It is possible to prevent this from happening
     * by making the `nonReentrant` function external, and making it call a
     * `private` function that does the actual work.
     */
    modifier nonReentrant() {
        _nonReentrantBefore();
        _;
        _nonReentrantAfter();
    }

    /**
     * @dev A `view` only version of {nonReentrant}. Use to block view functions
     * from being called, preventing reading from inconsistent contract state.
     *
     * CAUTION: This is a "view" modifier and does not change the reentrancy
     * status. Use it only on view functions. For payable or non-payable functions,
     * use the standard {nonReentrant} modifier instead.
     */
    modifier nonReentrantView() {
        _nonReentrantBeforeView();
        _;
    }

    function _nonReentrantBeforeView() private view {
        if (_reentrancyGuardEntered()) {
            revert ReentrancyGuardReentrantCall();
        }
    }

    function _nonReentrantBefore() private {
        // On the first call to nonReentrant, _status will be NOT_ENTERED
        _nonReentrantBeforeView();

        // Any calls to nonReentrant after this point will fail
        _reentrancyGuardStorageSlot().getUint256Slot().value = ENTERED;
    }

    function _nonReentrantAfter() private {
        // By storing the original value once again, a refund is triggered (see
        // https://eips.ethereum.org/EIPS/eip-2200)
        _reentrancyGuardStorageSlot().getUint256Slot().value = NOT_ENTERED;
    }

    /**
     * @dev Returns true if the reentrancy guard is currently set to "entered", which indicates there is a
     * `nonReentrant` function in the call stack.
     */
    function _reentrancyGuardEntered() internal view returns (bool) {
        return _reentrancyGuardStorageSlot().getUint256Slot().value == ENTERED;
    }

    function _reentrancyGuardStorageSlot() internal pure virtual returns (bytes32) {
        return REENTRANCY_GUARD_STORAGE;
    }
}


// File contracts/BountyEscrow.sol

// Original license: SPDX_License_Identifier: MIT
pragma solidity 0.8.24;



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
