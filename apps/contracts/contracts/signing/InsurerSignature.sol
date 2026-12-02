// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {QorePqcInterface} from "./QorePqcInterface.sol";

/// @title InsurerSignature
/// @notice Checks that a text was signed in QoreX by an account's registered,
///         possession-proven ML-DSA-87 key. Every failure reverts.
/// @dev QoreX `signArbitrary` signs `"qorechain-msg-v1|" + cosmosChainId + "|" + text`.
library InsurerSignature {
    address internal constant PQC_VERIFY = address(0x0a01);
    address internal constant PQC_KEY_STATUS = address(0x0a02);

    uint256 internal constant SIGNATURE_LENGTH = 4627;
    uint256 internal constant MAX_TEXT_LENGTH = 4096;
    uint8 internal constant ML_DSA_87 = 1;

    error BadSignatureLength(uint256 length);
    error TextTooLarge(uint256 length);
    error ReservedPrefix();
    error PrecompileInactive(address precompile);
    error PrecompileCallFailed(address precompile);
    error KeyNotRegistered(address account);
    error UnsupportedAlgorithm(uint8 algorithmId);
    error PossessionNotProven(address account);
    error BadSignature();

    /// @notice Reverts unless `signature` is `signer`'s current key signing `text`.
    /// @return keyHash keccak256 of the public key that checked the signature.
    function check(address signer, string memory cosmosChainId, bytes memory text, bytes memory signature)
        internal
        view
        returns (bytes32 keyHash)
    {
        if (signature.length != SIGNATURE_LENGTH) revert BadSignatureLength(signature.length);
        if (text.length == 0 || text.length > MAX_TEXT_LENGTH) revert TextTooLarge(text.length);
        if (_hasReservedPrefix(text)) revert ReservedPrefix();

        bytes memory pubkey = currentKey(signer);
        bytes memory message = bytes.concat("qorechain-msg-v1|", bytes(cosmosChainId), "|", text);

        (bool ok, bytes memory ret) =
            PQC_VERIFY.staticcall(abi.encodeCall(QorePqcInterface.pqcVerify, (pubkey, signature, message)));
        if (!ok) revert PrecompileCallFailed(PQC_VERIFY);
        if (ret.length == 0) revert PrecompileInactive(PQC_VERIFY);
        if (ret.length != 32 || abi.decode(ret, (uint256)) != 1) revert BadSignature();
        return keccak256(pubkey);
    }

    /// @notice The account's registered, possession-proven ML-DSA-87 key.
    function currentKey(address account) internal view returns (bytes memory pubkey) {
        (bool ok, bytes memory ret) =
            PQC_KEY_STATUS.staticcall(abi.encodeCall(QorePqcInterface.pqcKeyStatus, (account)));
        if (!ok) revert PrecompileCallFailed(PQC_KEY_STATUS);
        if (ret.length == 0) revert PrecompileInactive(PQC_KEY_STATUS);
        // Four head words plus the length word of the key; anything shorter is malformed.
        if (ret.length < 160) revert PrecompileCallFailed(PQC_KEY_STATUS);
        bool registered;
        uint8 algorithmId;
        bool proven;
        (registered, algorithmId, pubkey, proven) = abi.decode(ret, (bool, uint8, bytes, bool));
        if (!registered || pubkey.length == 0) revert KeyNotRegistered(account);
        if (algorithmId != ML_DSA_87) revert UnsupportedAlgorithm(algorithmId);
        if (!proven) revert PossessionNotProven(account);
    }

    function _hasReservedPrefix(bytes memory text) private pure returns (bool) {
        bytes memory prefix = "qorechain-";
        if (text.length < prefix.length) return false;
        for (uint256 i = 0; i < prefix.length; i++) {
            if (text[i] != prefix[i]) return false;
        }
        return true;
    }
}
