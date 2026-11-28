// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/**
 * @title ORBYTToken
 * @author ORBYT
 * @notice Fixed-supply ERC-20 utility token for the ORBYT SocialFi platform
 *         on Avalanche Fuji C-Chain (testnet only, no real monetary value).
 * @dev Built on OpenZeppelin Contracts v5.6.1 `ERC20`.
 *      - The entire supply (10,000,000 ORBT, 18 decimals) is minted once to an
 *        explicit treasury address in the constructor.
 *      - There is no owner, no admin role, no external mint/burn function,
 *        no pausing, no fees and no upgrade proxy. `_mint` is internal and is
 *        only reachable from the constructor, so supply can never increase.
 */
contract ORBYTToken is ERC20 {
    /// @notice Total supply minted at deployment: 10,000,000 ORBT (18 decimals).
    uint256 public constant INITIAL_SUPPLY = 10_000_000 * 10 ** 18;

    /// @notice Address that received the full initial supply.
    address public immutable treasury;

    /// @notice Thrown when the treasury address is the zero address.
    error InvalidTreasury();

    /**
     * @notice Deploys the token and mints the entire fixed supply to `treasury_`.
     * @param treasury_ Recipient of the initial supply (e.g. the deployer's testnet wallet).
     */
    constructor(address treasury_) ERC20("ORBYT", "ORBT") {
        if (treasury_ == address(0)) revert InvalidTreasury();
        treasury = treasury_;
        _mint(treasury_, INITIAL_SUPPLY);
    }
}
