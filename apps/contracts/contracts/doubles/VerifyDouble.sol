// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title VerifyDouble
/// @notice Hardhat-only stand-in for the 0x…0a01 precompile; never deployed.
/// @dev Installed with hardhat_setCode. It answers true only for inputs the test
///      helper first checked with a real ML-DSA-87 verification and approved.
contract VerifyDouble {
    mapping(bytes32 => bool) public approved;
    bool public failing;

    function approve(bytes32 digest) external {
        approved[digest] = true;
    }

    function setFailing(bool value) external {
        failing = value;
    }

    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message)
        external
        view
        returns (bool)
    {
        require(!failing, "verify double failing");
        return approved[keccak256(abi.encode(pubkey, signature, message))];
    }
}
