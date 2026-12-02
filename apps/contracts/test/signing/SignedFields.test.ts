import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { network } from "hardhat";
import { getAddress } from "viem";

const v = JSON.parse(readFileSync(new URL("../vectors/texts.json", import.meta.url), "utf8")) as Record<
  "approve" | "pause",
  Record<string, string>[]
>;
const a = (x: string) => getAddress(x.toLowerCase());

describe("SignedFields", async () => {
  const { viem } = await network.create();
  const probe = await viem.deployContract("SigningProbe");

  for (const x of v.approve) {
    it(`builds ${x.text.slice(0, 40)}…`, async () => {
      assert.equal(
        await probe.read.approveText([BigInt(x.chainId), a(x.pool), BigInt(x.claimId), BigInt(x.amount), a(x.holder), BigInt(x.nonce), BigInt(x.expiry)]),
        x.text,
      );
    });
  }
  for (const x of v.pause) {
    it(`builds ${x.text.slice(0, 40)}…`, async () => {
      assert.equal(await probe.read.pauseText([BigInt(x.chainId), a(x.pool), x.paused === "true", BigInt(x.nonce), BigInt(x.expiry)]), x.text);
    });
  }
});
