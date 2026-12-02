// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title SignedFields
/// @notice Builds the exact texts the insurer and policyholders sign:
///         lowercase hex, decimal numbers, fields joined with "|".
library SignedFields {
    bytes16 private constant HEX = "0123456789abcdef";

    function hexAddress(address account) internal pure returns (bytes memory out) {
        out = new bytes(42);
        out[0] = "0";
        out[1] = "x";
        uint160 value = uint160(account);
        for (uint256 i = 41; i > 1; i--) {
            out[i] = HEX[value & 0xf];
            value >>= 4;
        }
    }

    function decimal(uint256 value) internal pure returns (bytes memory out) {
        if (value == 0) return "0";
        uint256 digits;
        for (uint256 v = value; v != 0; v /= 10) digits++;
        out = new bytes(digits);
        for (uint256 i = digits; i > 0; i--) {
            out[i - 1] = bytes1(uint8(48 + (value % 10)));
            value /= 10;
        }
    }

    /// @notice `maat-v1|approve|<chainId>|<pool>|<claimId>|<amount>|<holder>|<nonce>|<expiry>`
    function approve(
        uint256 chainId,
        address pool,
        uint256 claimId,
        uint256 amount,
        address holder,
        uint256 nonce,
        uint256 expiry
    ) internal pure returns (bytes memory) {
        return bytes.concat(
            "maat-v1|approve|",
            decimal(chainId),
            "|",
            hexAddress(pool),
            "|",
            decimal(claimId),
            "|",
            decimal(amount),
            "|",
            hexAddress(holder),
            "|",
            decimal(nonce),
            "|",
            decimal(expiry)
        );
    }

    /// @notice `maat-v1|pause|<chainId>|<pool>|<true|false>|<nonce>|<expiry>`
    function pause(uint256 chainId, address pool, bool paused, uint256 nonce, uint256 expiry)
        internal
        pure
        returns (bytes memory)
    {
        return bytes.concat(
            "maat-v1|pause|",
            decimal(chainId),
            "|",
            hexAddress(pool),
            "|",
            paused ? bytes("true") : bytes("false"),
            "|",
            decimal(nonce),
            "|",
            decimal(expiry)
        );
    }
}
