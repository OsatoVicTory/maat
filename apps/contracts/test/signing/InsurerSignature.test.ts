import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { mldsa87 } from "@qorechain/pqc";
import { network } from "hardhat";
import { bytesToHex, keccak256, toHex } from "viem";

import { COSMOS_CHAIN_ID, PQC_KEY_STATUS, PQC_VERIFY, installPrecompiles, pqKey, signedBytes } from "../fixtures/mldsaSigner.js";

describe("InsurerSignature", async () => {
  const conn = await network.create();
  const { viem } = conn;
  const pq = await installPrecompiles(conn);
  const gate = await viem.deployContract("SigningProbe");
  const [, alice, bob] = await viem.getWalletClients();
  const aliceKey = pqKey(1);
  const text = "maat-v1|approve|9800|test";
  const check = (signer: `0x${string}`, t: string, sig: `0x${string}`) =>
    gate.read.check([signer, COSMOS_CHAIN_ID, toHex(t), sig]);

  await pq.register(alice.account.address, aliceKey);
  const goodSig = await pq.sign(aliceKey, text);

  it("accepts the registered key's signature and returns the key hash", async () => {
    const hash = await check(alice.account.address, text, goodSig);
    assert.equal(hash, keccak256(bytesToHex(aliceKey.publicKey)));
  });

  it("refuses a changed text", async () => {
    await viem.assertions.revertWithCustomError(check(alice.account.address, text + "x", goodSig), gate, "BadSignature");
  });

  it("refuses the signature for another account", async () => {
    await pq.register(bob.account.address, pqKey(2));
    await viem.assertions.revertWithCustomError(check(bob.account.address, text, goodSig), gate, "BadSignature");
  });

  it("refuses a signature of the wrong length before any precompile call", async () => {
    await viem.assertions.revertWithCustomErrorWithArgs(
      check(alice.account.address, text, "0x1234"),
      gate,
      "BadSignatureLength",
      [2n],
    );
  });

  it("refuses an empty text and a text over 4,096 bytes", async () => {
    await viem.assertions.revertWithCustomError(check(alice.account.address, "", goodSig), gate, "TextTooLarge");
    await viem.assertions.revertWithCustomError(
      check(alice.account.address, "a".repeat(4097), goodSig),
      gate,
      "TextTooLarge",
    );
  });

  it("refuses a text that starts with the reserved prefix", async () => {
    await viem.assertions.revertWithCustomError(
      check(alice.account.address, "qorechain-msg-v1|x", goodSig),
      gate,
      "ReservedPrefix",
    );
  });

  it("refuses an account with no key", async () => {
    const [, , , carol] = await viem.getWalletClients();
    await viem.assertions.revertWithCustomError(check(carol.account.address, text, goodSig), gate, "KeyNotRegistered");
  });

  it("refuses a key registered without proof of possession", async () => {
    const [, , , , dave] = await viem.getWalletClients();
    const key = pqKey(4);
    await pq.register(dave.account.address, key, { proven: false });
    const sig = await pq.sign(key, text);
    await viem.assertions.revertWithCustomError(check(dave.account.address, text, sig), gate, "PossessionNotProven");
  });

  it("refuses a key of another algorithm", async () => {
    const [, , , , , erin] = await viem.getWalletClients();
    const key = pqKey(5);
    await pq.register(erin.account.address, key, { algorithmId: 2 });
    const sig = await pq.sign(key, text);
    await viem.assertions.revertWithCustomError(check(erin.account.address, text, sig), gate, "UnsupportedAlgorithm");
  });

  it("refuses the old key's signatures after a rotation", async () => {
    const [, , , , , , frank] = await viem.getWalletClients();
    const oldKey = pqKey(6);
    const newKey = pqKey(7);
    await pq.register(frank.account.address, oldKey);
    const oldSig = await pq.sign(oldKey, text);
    assert.equal(await check(frank.account.address, text, oldSig), keccak256(bytesToHex(oldKey.publicKey)));
    await pq.register(frank.account.address, newKey);
    await viem.assertions.revertWithCustomError(check(frank.account.address, text, oldSig), gate, "BadSignature");
    const newSig = await pq.sign(newKey, text);
    assert.equal(await check(frank.account.address, text, newSig), keccak256(bytesToHex(newKey.publicKey)));
  });

  it("never approves a signature that real ML-DSA-87 rejects", async () => {
    const forged = new Uint8Array(4627).fill(7);
    assert.equal(mldsa87.verify(aliceKey.publicKey, signedBytes(text), forged), false);
    await pq.approve(aliceKey.publicKey, forged, signedBytes(text));
    await viem.assertions.revertWithCustomError(
      check(alice.account.address, text, bytesToHex(forged)),
      gate,
      "BadSignature",
    );
  });

  it("fails closed when a precompile reverts", async () => {
    await pq.keyStatus.write.setFailing([true]);
    await viem.assertions.revertWithCustomErrorWithArgs(
      check(alice.account.address, text, goodSig),
      gate,
      "PrecompileCallFailed",
      [PQC_KEY_STATUS],
    );
    await pq.keyStatus.write.setFailing([false]);
    await pq.verifier.write.setFailing([true]);
    await viem.assertions.revertWithCustomErrorWithArgs(
      check(alice.account.address, text, goodSig),
      gate,
      "PrecompileCallFailed",
      [PQC_VERIFY],
    );
    await pq.verifier.write.setFailing([false]);
  });
});
