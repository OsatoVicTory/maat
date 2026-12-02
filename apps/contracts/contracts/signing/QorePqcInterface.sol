// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title QorePqcInterface
/// @notice The QoreChain post-quantum precompiles Maat calls.
/// @dev `pqcVerify` lives at 0x…0a01 and `pqcKeyStatus` at 0x…0a02. Both exist
///      on the QoreChain testnet only, and an inactive precompile answers with
///      empty return data, so callers must fail closed.
interface QorePqcInterface {
    /// @notice Checks an ML-DSA-87 signature over `message`, exactly as given.
    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message)
        external
        view
        returns (bool valid);

    /// @notice Reads the post-quantum key registered for `account`.
    /// @return registered Whether the account has a key.
    /// @return algorithmId 1 for ML-DSA-87.
    /// @return pubkey The registered public key.
    /// @return possessionProven Whether the key was registered with a proof of possession.
    function pqcKeyStatus(address account)
        external
        view
        returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven);
}
