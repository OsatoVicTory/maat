// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title KeyStatusDouble
/// @notice Hardhat-only stand-in for the 0x…0a02 precompile; never deployed.
contract KeyStatusDouble {
    struct Status {
        bool registered;
        uint8 algorithmId;
        bytes pubkey;
        bool possessionProven;
    }

    mapping(address => Status) private statuses;
    bool public failing;

    function setStatus(address account, bool registered, uint8 algorithmId, bytes calldata pubkey, bool proven)
        external
    {
        statuses[account] = Status(registered, algorithmId, pubkey, proven);
    }

    function setFailing(bool value) external {
        failing = value;
    }

    function pqcKeyStatus(address account) external view returns (bool, uint8, bytes memory, bool) {
        require(!failing, "key status double failing");
        Status storage s = statuses[account];
        return (s.registered, s.algorithmId, s.pubkey, s.possessionProven);
    }
}
