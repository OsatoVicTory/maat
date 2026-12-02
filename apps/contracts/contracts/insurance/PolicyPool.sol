// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {InsurerSignature} from "../signing/InsurerSignature.sol";
import {SignedFields} from "../signing/SignedFields.sol";

/// @title PolicyPool
/// @notice Small device-damage cover paid out by an AI claim agent within
///         hard limits. Instant payouts come from the insurer's own account
///         through a linked agent key the chain caps per claim and per day
///         (`payClaim` must be sent by the insurer's account). Larger payouts
///         come from this pool's reserve, only with the insurer's ML-DSA-87
///         approval checked on chain against the key pinned at deployment.
contract PolicyPool {
    string public constant COSMOS_CHAIN_ID = "qorechain-diana";
    uint256 public constant MAX_SIGNATURE_LIFETIME = 1 hours;

    struct Product {
        uint256 premium;
        uint256 maxPayout;
        uint64 waitSeconds;
        uint32 claimsPerPeriod;
        uint64 periodSeconds;
        bool active;
    }

    struct Policy {
        address holder;
        uint256 productId;
        uint64 start;
    }

    enum ClaimStatus {
        None,
        Open,
        Paid,
        Review,
        Rejected
    }

    struct Claim {
        uint256 policyId;
        bytes32 evidenceHash;
        uint64 filedAt;
        ClaimStatus status;
        uint256 paid;
        bytes32 decisionHash;
    }

    address public immutable insurer;
    address public immutable agentAccount;
    bytes32 public insurerKeyHash;
    bool public paused;

    uint256 public productCount;
    uint256 public policyCount;
    uint256 public claimCount;
    mapping(uint256 => Product) private _products;
    mapping(uint256 => Policy) private _policies;
    mapping(uint256 => Claim) private _claims;
    mapping(address => uint256[]) private _policiesOf;
    mapping(bytes32 => bool) public usedEvidence;
    mapping(uint256 => mapping(uint256 => uint256)) public claimsIn;
    mapping(uint256 => bool) public usedNonce;

    event ProductCreated(uint256 indexed productId, uint256 premium, uint256 maxPayout);
    event PolicyBought(uint256 indexed policyId, address indexed holder, uint256 indexed productId);
    event ClaimFiled(uint256 indexed claimId, uint256 indexed policyId, bytes32 evidenceHash);
    event ClaimPaid(uint256 indexed claimId, address indexed holder, uint256 amount, bool approved, bytes32 decisionHash);
    event ReviewRequested(uint256 indexed claimId, bytes32 decisionHash);
    event ClaimRejected(uint256 indexed claimId, bytes32 decisionHash);
    event Paused(bool paused);
    event InsurerKeyRepinned(bytes32 keyHash);

    error NotInsurer();
    error NotAgent();
    error NotHolder();
    error PolicyInactive();
    error WrongPremium();
    error EvidenceUsed();
    error InWaitingPeriod(uint64 coverStarts);
    error OverMaxPayout(uint256 maxPayout);
    error PeriodLimit();
    error ClaimClosed();
    error IsPaused();
    error NonceUsed();
    error Expired();
    error ExpiryTooFar();
    error InsurerKeyChanged();
    error TextTooLong();
    error NoAmount();
    error ReserveTooLow();
    error TransferFailed();
    error SameKey();

    modifier onlyInsurer() {
        if (msg.sender != insurer) revert NotInsurer();
        _;
    }

    modifier notPaused() {
        if (paused) revert IsPaused();
        _;
    }

    constructor(address insurer_, address agentAccount_) {
        insurer = insurer_;
        agentAccount = agentAccount_;
        insurerKeyHash = keccak256(InsurerSignature.currentKey(insurer_));
    }

    receive() external payable {}

    // ---- products and policies ----

    function createProduct(
        uint256 premium,
        uint256 maxPayout,
        uint64 waitSeconds,
        uint32 claimsPerPeriod,
        uint64 periodSeconds
    ) external onlyInsurer returns (uint256 productId) {
        if (claimsPerPeriod == 0 || periodSeconds == 0 || maxPayout == 0) revert NoAmount();
        productId = ++productCount;
        _products[productId] = Product(premium, maxPayout, waitSeconds, claimsPerPeriod, periodSeconds, true);
        emit ProductCreated(productId, premium, maxPayout);
    }

    function setProductActive(uint256 productId, bool active) external onlyInsurer {
        _products[productId].active = active;
    }

    /// @notice Buys cover; the premium goes straight to the insurer.
    function buyPolicy(uint256 productId) external payable notPaused returns (uint256 policyId) {
        Product storage p = _products[productId];
        if (!p.active) revert PolicyInactive();
        if (msg.value != p.premium) revert WrongPremium();
        policyId = ++policyCount;
        _policies[policyId] = Policy(msg.sender, productId, uint64(block.timestamp));
        _policiesOf[msg.sender].push(policyId);
        emit PolicyBought(policyId, msg.sender, productId);
        _pay(insurer, msg.value);
    }

    // ---- claims ----

    function fileClaim(uint256 policyId, bytes32 evidenceHash) external notPaused returns (uint256 claimId) {
        Policy storage pol = _policies[policyId];
        if (pol.holder != msg.sender) revert NotHolder();
        if (!_products[pol.productId].active) revert PolicyInactive();
        if (usedEvidence[evidenceHash]) revert EvidenceUsed();
        usedEvidence[evidenceHash] = true;
        claimId = ++claimCount;
        _claims[claimId] = Claim(policyId, evidenceHash, uint64(block.timestamp), ClaimStatus.Open, 0, bytes32(0));
        emit ClaimFiled(claimId, policyId, evidenceHash);
    }

    /// @notice Instant payout from the insurer's own account (sent by the agent's
    ///         linked key through MsgExecuteEVM, which the chain caps), forwarded to the holder.
    function payClaim(uint256 claimId, bytes32 decisionHash) external payable onlyInsurer notPaused {
        (Claim storage c, Policy storage pol, Product storage prod) = _open(claimId);
        if (msg.value == 0) revert NoAmount();
        if (msg.value > prod.maxPayout) revert OverMaxPayout(prod.maxPayout);
        _checkCover(c, pol, prod);
        _settle(claimId, c, pol, msg.value, false, decisionHash);
    }

    function requestReview(uint256 claimId, bytes32 decisionHash) external {
        if (msg.sender != agentAccount) revert NotAgent();
        Claim storage c = _claims[claimId];
        if (c.status != ClaimStatus.Open) revert ClaimClosed();
        c.status = ClaimStatus.Review;
        c.decisionHash = decisionHash;
        emit ReviewRequested(claimId, decisionHash);
    }

    function rejectClaim(uint256 claimId, bytes32 decisionHash) external {
        if (msg.sender != agentAccount && msg.sender != insurer) revert NotAgent();
        Claim storage c = _claims[claimId];
        if (c.status != ClaimStatus.Open && c.status != ClaimStatus.Review) revert ClaimClosed();
        c.status = ClaimStatus.Rejected;
        c.decisionHash = decisionHash;
        emit ClaimRejected(claimId, decisionHash);
    }

    /// @notice Pays from the reserve with the insurer's post-quantum approval;
    ///         anyone may relay it. The product's maximum doesn't apply.
    function payApproved(uint256 claimId, uint256 amount, uint256 nonce, uint64 expiry, bytes calldata sig)
        external
        notPaused
    {
        Claim storage c = _claims[claimId];
        if (c.status != ClaimStatus.Open && c.status != ClaimStatus.Review) revert ClaimClosed();
        Policy storage pol = _policies[c.policyId];
        Product storage prod = _products[pol.productId];
        if (amount == 0) revert NoAmount();
        if (amount > address(this).balance) revert ReserveTooLow();
        _checkCover(c, pol, prod);
        _insurerApproved(
            SignedFields.approve(block.chainid, address(this), claimId, amount, pol.holder, nonce, expiry), nonce, expiry, sig
        );
        _settle(claimId, c, pol, amount, true, c.decisionHash);
    }

    // ---- pause and keys ----

    function pause(bool value) external onlyInsurer {
        paused = value;
        emit Paused(value);
    }

    /// @notice Pause or resume with the insurer's signed text, relayed by anyone.
    function setPaused(bool value, uint256 nonce, uint64 expiry, bytes calldata sig) external {
        _insurerApproved(SignedFields.pause(block.chainid, address(this), value, nonce, expiry), nonce, expiry, sig);
        paused = value;
        emit Paused(value);
    }

    /// @notice After the insurer rotates their ML-DSA key, pins the new one.
    function repinInsurerKey() external onlyInsurer {
        bytes32 current = keccak256(InsurerSignature.currentKey(insurer));
        if (current == insurerKeyHash) revert SameKey();
        insurerKeyHash = current;
        emit InsurerKeyRepinned(current);
    }

    function withdraw(uint256 amount) external onlyInsurer {
        _pay(insurer, amount);
    }

    // ---- views ----

    function getProduct(uint256 id) external view returns (Product memory) {
        return _products[id];
    }

    function getPolicy(uint256 id) external view returns (Policy memory) {
        return _policies[id];
    }

    function getClaim(uint256 id) external view returns (Claim memory) {
        return _claims[id];
    }

    function policiesOf(address holder) external view returns (uint256[] memory) {
        return _policiesOf[holder];
    }

    function approvalText(uint256 claimId, uint256 amount, uint256 nonce, uint64 expiry)
        external
        view
        returns (bytes memory)
    {
        address holder = _policies[_claims[claimId].policyId].holder;
        return SignedFields.approve(block.chainid, address(this), claimId, amount, holder, nonce, expiry);
    }

    function pauseText(bool value, uint256 nonce, uint64 expiry) external view returns (bytes memory) {
        return SignedFields.pause(block.chainid, address(this), value, nonce, expiry);
    }

    /// @notice When the policy's cover starts (after the waiting period).
    function coverStarts(uint256 policyId) public view returns (uint64) {
        Policy storage pol = _policies[policyId];
        return pol.start + _products[pol.productId].waitSeconds;
    }

    // ---- internals ----

    function _open(uint256 claimId) private view returns (Claim storage c, Policy storage pol, Product storage prod) {
        c = _claims[claimId];
        if (c.status != ClaimStatus.Open) revert ClaimClosed();
        pol = _policies[c.policyId];
        prod = _products[pol.productId];
    }

    function _checkCover(Claim storage c, Policy storage pol, Product storage prod) private view {
        uint64 starts = pol.start + prod.waitSeconds;
        if (c.filedAt < starts) revert InWaitingPeriod(starts);
        uint256 period = (block.timestamp - pol.start) / prod.periodSeconds;
        if (claimsIn[c.policyId][period] >= prod.claimsPerPeriod) revert PeriodLimit();
    }

    function _settle(uint256 claimId, Claim storage c, Policy storage pol, uint256 amount, bool approved, bytes32 decisionHash)
        private
    {
        Product storage prod = _products[pol.productId];
        uint256 period = (block.timestamp - pol.start) / prod.periodSeconds;
        claimsIn[c.policyId][period] += 1;
        c.status = ClaimStatus.Paid;
        c.paid = amount;
        c.decisionHash = decisionHash;
        emit ClaimPaid(claimId, pol.holder, amount, approved, decisionHash);
        _pay(pol.holder, amount);
    }

    function _insurerApproved(bytes memory text, uint256 nonce, uint64 expiry, bytes calldata sig) private {
        if (block.timestamp > expiry) revert Expired();
        if (expiry > block.timestamp + MAX_SIGNATURE_LIFETIME) revert ExpiryTooFar();
        if (usedNonce[nonce]) revert NonceUsed();
        bytes32 keyHash = InsurerSignature.check(insurer, COSMOS_CHAIN_ID, text, sig);
        if (keyHash != insurerKeyHash) revert InsurerKeyChanged();
        usedNonce[nonce] = true;
    }

    function _pay(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
