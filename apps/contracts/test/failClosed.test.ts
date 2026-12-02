import { describe, it } from "node:test";

import { network } from "hardhat";
import { toHex } from "viem";

import { COSMOS_CHAIN_ID, PQC_KEY_STATUS, PQC_VERIFY, installPrecompiles, pqKey } from "./fixtures/mldsaSigner.js";

// On a network where a precompile is not active, a call to its address succeeds
// with empty return data. The gate must refuse instead of reading that as "valid".
describe("inactive precompiles", async () => {
  const conn = await network.create();
  const { viem } = conn;
  const gate = await viem.deployContract("SigningProbe");
  const [, alice] = await viem.getWalletClients();
  const text = "maat-v1|approve|9800|fail-closed";

  it("refuses when pqcKeyStatus is not active", async () => {
    const sig = toHex(new Uint8Array(4627));
    await viem.assertions.revertWithCustomErrorWithArgs(
      gate.read.check([alice.account.address, COSMOS_CHAIN_ID, toHex(text), sig]),
      gate,
      "PrecompileInactive",
      [PQC_KEY_STATUS],
    );
  });

  it("refuses when pqcVerify is not active", async () => {
    const pq = await installPrecompiles(conn);
    const key = pqKey(9);
    await pq.register(alice.account.address, key);
    const sig = await pq.sign(key, text);
    await pq.deactivate(PQC_VERIFY);
    await viem.assertions.revertWithCustomErrorWithArgs(
      gate.read.check([alice.account.address, COSMOS_CHAIN_ID, toHex(text), sig]),
      gate,
      "PrecompileInactive",
      [PQC_VERIFY],
    );
  });
});
