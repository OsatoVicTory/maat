// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {InsurerSignature} from "../signing/InsurerSignature.sol";
import {SignedFields} from "../signing/SignedFields.sol";

/// @title SigningProbe
/// @notice Exposes InsurerSignature and SignedFields to tests; never deployed.
contract SigningProbe {
    function check(address signer, string calldata cosmosChainId, bytes calldata text, bytes calldata signature)
        external
        view
        returns (bytes32)
    {
        return InsurerSignature.check(signer, cosmosChainId, text, signature);
    }

    function approveText(
        uint256 chainId,
        address pool,
        uint256 claimId,
        uint256 amount,
        address holder,
        uint256 nonce,
        uint256 expiry
    ) external pure returns (string memory) {
        return string(SignedFields.approve(chainId, pool, claimId, amount, holder, nonce, expiry));
    }

    function pauseText(uint256 chainId, address pool, bool paused, uint256 nonce, uint256 expiry)
        external
        pure
        returns (string memory)
    {
        return string(SignedFields.pause(chainId, pool, paused, nonce, expiry));
    }
}
