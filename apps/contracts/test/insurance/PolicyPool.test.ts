import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";
import { getAddress, hexToString, keccak256, parseEther, toHex } from "viem";

import { installPrecompiles, pqKey } from "../fixtures/mldsaSigner.js";

const WAIT = 120;
const PERIOD = 90 * 86_400;
const DECISION = keccak256(toHex("decision"));

describe("PolicyPool", async () => {
  const conn = await network.create();
  const { viem, networkHelpers } = conn;
  const pq = await installPrecompiles(conn);
  const [insurer, agent, holder, holder2, outsider] = await viem.getWalletClients();
  const insurerKey = pqKey(51);
  await pq.register(insurer.account.address, insurerKey);
  const publicClient = await viem.getPublicClient();
  const now = async () => BigInt(await networkHelpers.time.latest());
  let evidence = 0;
  const photo = () => keccak256(toHex(`photo ${evidence++}`));
  let nonce = 100n;

  async function setup() {
    const pool = await viem.deployContract("PolicyPool", [insurer.account.address, agent.account.address]);
    await pool.write.createProduct([parseEther("1"), parseEther("3"), BigInt(WAIT), 1, BigInt(PERIOD)], { account: insurer.account });
    await insurer.sendTransaction({ to: pool.address, value: parseEther("10") });
    await pool.write.buyPolicy([1n], { account: holder.account, value: parseEther("1") });
    return pool;
  }
  type Pool = Awaited<ReturnType<typeof setup>>;

  async function fileAfterWait(pool: Pool, policyId = 1n, account = holder.account) {
    await networkHelpers.time.increase(WAIT);
    await pool.write.fileClaim([policyId, photo()], { account });
    return await pool.read.claimCount();
  }

  async function approval(pool: Pool, claimId: bigint, amount: bigint, opts: { key?: typeof insurerKey; expiry?: bigint } = {}) {
    const n = nonce++;
    const expiry = opts.expiry ?? (await now()) + 600n;
    const text = hexToString(await pool.read.approvalText([claimId, amount, n, expiry]));
    return [claimId, amount, n, expiry, await pq.sign(opts.key ?? insurerKey, text)] as const;
  }

  it("pins the insurer's key and forwards premiums to the insurer", async () => {
    const pool = await viem.deployContract("PolicyPool", [insurer.account.address, agent.account.address]);
    assert.equal(await pool.read.insurerKeyHash(), keccak256(toHex(insurerKey.publicKey)));
    await pool.write.createProduct([parseEther("1"), parseEther("3"), BigInt(WAIT), 1, BigInt(PERIOD)], { account: insurer.account });
    const before = await publicClient.getBalance({ address: insurer.account.address });
    await pool.write.buyPolicy([1n], { account: holder.account, value: parseEther("1") });
    assert.equal((await publicClient.getBalance({ address: insurer.account.address })) - before, parseEther("1"));
    await viem.assertions.revertWithCustomError(pool.write.buyPolicy([1n], { account: holder.account, value: 1n }), pool, "WrongPremium");
  });

  it("refuses a deployment for an insurer without a possession-proven key", async () => {
    await pq.register(outsider.account.address, pqKey(52), { proven: false });
    await assert.rejects(viem.deployContract("PolicyPool", [outsider.account.address, agent.account.address]));
  });

  it("lets only the holder file, and refuses the same photo twice", async () => {
    const pool = await setup();
    const hash = photo();
    await viem.assertions.revertWithCustomError(pool.write.fileClaim([1n, hash], { account: outsider.account }), pool, "NotHolder");
    await pool.write.fileClaim([1n, hash], { account: holder.account });
    await viem.assertions.revertWithCustomError(pool.write.fileClaim([1n, hash], { account: holder.account }), pool, "EvidenceUsed");
  });

  it("pays an instant claim only from the insurer's account, to the holder, within the maximum", async () => {
    const pool = await setup();
    const id = await fileAfterWait(pool);
    await viem.assertions.revertWithCustomError(pool.write.payClaim([id, DECISION], { account: agent.account, value: 1n }), pool, "NotInsurer");
    await viem.assertions.revertWithCustomError(
      pool.write.payClaim([id, DECISION], { account: insurer.account, value: parseEther("3.1") }),
      pool,
      "OverMaxPayout",
    );
    const before = await publicClient.getBalance({ address: holder.account.address });
    await viem.assertions.emitWithArgs(
      pool.write.payClaim([id, DECISION], { account: insurer.account, value: parseEther("2") }),
      pool,
      "ClaimPaid",
      [id, getAddress(holder.account.address), parseEther("2"), false, DECISION],
    );
    assert.equal((await publicClient.getBalance({ address: holder.account.address })) - before, parseEther("2"));
    await viem.assertions.revertWithCustomError(pool.write.payClaim([id, DECISION], { account: insurer.account, value: 1n }), pool, "ClaimClosed");
  });

  it("refuses claims filed inside the waiting period and a second claim in the period", async () => {
    const pool = await setup();
    await pool.write.fileClaim([1n, photo()], { account: holder.account });
    await viem.assertions.revertWithCustomError(pool.write.payClaim([1n, DECISION], { account: insurer.account, value: 1n }), pool, "InWaitingPeriod");
    const id = await fileAfterWait(pool);
    await pool.write.payClaim([id, DECISION], { account: insurer.account, value: 1n });
    await pool.write.fileClaim([1n, photo()], { account: holder.account });
    await viem.assertions.revertWithCustomError(pool.write.payClaim([id + 1n, DECISION], { account: insurer.account, value: 1n }), pool, "PeriodLimit");
  });

  it("lets only the agent account ask for review, and the agent or insurer reject", async () => {
    const pool = await setup();
    const id = await fileAfterWait(pool);
    await viem.assertions.revertWithCustomError(pool.write.requestReview([id, DECISION], { account: outsider.account }), pool, "NotAgent");
    await pool.write.requestReview([id, DECISION], { account: agent.account });
    await viem.assertions.revertWithCustomError(pool.write.rejectClaim([id, DECISION], { account: outsider.account }), pool, "NotAgent");
    await pool.write.rejectClaim([id, DECISION], { account: insurer.account });
    await viem.assertions.revertWithCustomError(pool.write.requestReview([id, DECISION], { account: agent.account }), pool, "ClaimClosed");
  });

  it("pays an approved claim above the maximum from the reserve, relayed by anyone", async () => {
    const pool = await setup();
    const id = await fileAfterWait(pool);
    await pool.write.requestReview([id, DECISION], { account: agent.account });
    const args = await approval(pool, id, parseEther("5"));
    const before = await publicClient.getBalance({ address: holder.account.address });
    await pool.write.payApproved(args, { account: agent.account });
    assert.equal((await publicClient.getBalance({ address: holder.account.address })) - before, parseEther("5"));
    const c = await pool.read.getClaim([id]);
    assert.equal(c.paid, parseEther("5"));
  });

  it("refuses forged, altered, replayed and expired approvals", async () => {
    const pool = await setup();
    const id = await fileAfterWait(pool);
    const forged = await approval(pool, id, parseEther("2"), { key: pqKey(53) });
    await viem.assertions.revertWithCustomError(pool.write.payApproved(forged, { account: agent.account }), pool, "BadSignature");
    const good = await approval(pool, id, parseEther("2"));
    await viem.assertions.revertWithCustomError(
      pool.write.payApproved([good[0], parseEther("5"), good[2], good[3], good[4]], { account: agent.account }),
      pool,
      "BadSignature",
    );
    const expired = await approval(pool, id, parseEther("2"), { expiry: (await now()) + 5n });
    await networkHelpers.time.increase(30);
    await viem.assertions.revertWithCustomError(pool.write.payApproved(expired, { account: agent.account }), pool, "Expired");
    const far = await approval(pool, id, parseEther("2"), { expiry: (await now()) + 7200n });
    await viem.assertions.revertWithCustomError(pool.write.payApproved(far, { account: agent.account }), pool, "ExpiryTooFar");
    const fresh = await approval(pool, id, parseEther("2"));
    await pool.write.payApproved(fresh, { account: agent.account });
    await pool.write.buyPolicy([1n], { account: holder2.account, value: parseEther("1") });
    const id2 = await fileAfterWait(pool, 2n, holder2.account);
    const replay = [id2, fresh[1], fresh[2], fresh[3], fresh[4]] as const;
    await viem.assertions.revertWithCustomError(pool.write.payApproved(replay, { account: agent.account }), pool, "NonceUsed");
  });

  it("pauses with the insurer's signed text, refuses claims while paused, and resumes", async () => {
    const pool = await setup();
    const pauseArgs = async (value: boolean) => {
      const n = nonce++;
      const expiry = (await now()) + 600n;
      return [value, n, expiry, await pq.sign(insurerKey, hexToString(await pool.read.pauseText([value, n, expiry])))] as const;
    };
    const forged = await pauseArgs(true);
    await viem.assertions.revertWithCustomError(
      pool.write.setPaused([false, forged[1], forged[2], forged[3]], { account: outsider.account }),
      pool,
      "BadSignature",
    );
    await pool.write.setPaused(await pauseArgs(true), { account: agent.account });
    await viem.assertions.revertWithCustomError(pool.write.fileClaim([1n, photo()], { account: holder.account }), pool, "IsPaused");
    await pool.write.setPaused(await pauseArgs(false), { account: agent.account });
    await pool.write.fileClaim([1n, photo()], { account: holder.account });
  });

  it("refuses approvals after the insurer's key rotates until the insurer re-pins", async () => {
    const pool = await setup();
    const id = await fileAfterWait(pool);
    const rotated = pqKey(54);
    await pq.register(insurer.account.address, rotated);
    const args = await approval(pool, id, parseEther("1"), { key: rotated });
    await viem.assertions.revertWithCustomError(pool.write.payApproved(args, { account: agent.account }), pool, "InsurerKeyChanged");
    await viem.assertions.revertWithCustomError(pool.write.repinInsurerKey({ account: outsider.account }), pool, "NotInsurer");
    await pool.write.repinInsurerKey({ account: insurer.account });
    await pool.write.payApproved(await approval(pool, id, parseEther("1"), { key: rotated }), { account: agent.account });
    await pq.register(insurer.account.address, insurerKey);
  });

  it("refuses an approved payout larger than the reserve", async () => {
    const pool = await setup();
    const id = await fileAfterWait(pool);
    await viem.assertions.revertWithCustomError(
      pool.write.payApproved(await approval(pool, id, parseEther("100")), { account: agent.account }),
      pool,
      "ReserveTooLow",
    );
  });

  it("returns the holder's policies", async () => {
    const pool = await setup();
    assert.deepEqual(await pool.read.policiesOf([holder.account.address]), [1n]);
    assert.equal(typeof (await pool.read.coverStarts([1n])), "bigint");
  });
});
