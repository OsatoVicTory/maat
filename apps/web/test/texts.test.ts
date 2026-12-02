import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { approveText, pauseText, sessionText } from "../src/qorex/texts";

const v = JSON.parse(readFileSync(new URL("../../contracts/test/vectors/texts.json", import.meta.url), "utf8")) as Record<
  "approve" | "pause" | "session",
  Record<string, string>[]
>;

describe("signed texts", () => {
  for (const x of v.approve) {
    it(`approval matches ${x.text.slice(0, 36)}…`, () => {
      expect(approveText({ chainId: BigInt(x.chainId), pool: x.pool, claimId: BigInt(x.claimId), amount: BigInt(x.amount), holder: x.holder, nonce: BigInt(x.nonce), expiry: BigInt(x.expiry) })).toBe(x.text);
    });
  }
  for (const x of v.pause) {
    it(`pause matches ${x.text.slice(0, 36)}…`, () => {
      expect(pauseText({ chainId: BigInt(x.chainId), pool: x.pool, paused: x.paused === "true", nonce: BigInt(x.nonce), expiry: BigInt(x.expiry) })).toBe(x.text);
    });
  }
  for (const x of v.session) {
    it(`session matches ${x.text.slice(0, 36)}…`, () => {
      expect(sessionText({ chainId: BigInt(x.chainId), pool: x.pool, holder: x.holder, nonce: BigInt(x.nonce), expiry: BigInt(x.expiry) })).toBe(x.text);
    });
  }
  it("refuses malformed fields", () => {
    expect(() => pauseText({ chainId: 9800n, pool: "0x1", paused: true, nonce: 1n, expiry: 1n })).toThrow(/address/);
    expect(() => sessionText({ chainId: 9800n, pool: v.session[0].pool, holder: v.session[0].holder, nonce: -1n, expiry: 1n })).toThrow(/negative/);
  });
});
