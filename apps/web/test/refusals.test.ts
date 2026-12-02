import { describe, expect, it } from "vitest";

import { poolAbi } from "../src/chain/generated/contracts";
import { QorexError } from "../src/qorex/signer";
import { CONTRACT_MESSAGES, refusalMessage } from "../src/ui/refusals";

const contractError = (errorName: string) => ({ shortMessage: "reverted", cause: { cause: { data: { errorName } } } });

describe("refusal messages", () => {
  it("cover every custom error of the pool", () => {
    const names = poolAbi.filter((x) => x.type === "error").map((x) => (x as { name: string }).name);
    for (const name of names) expect(CONTRACT_MESSAGES[name], name).toBeTruthy();
  });

  it("use the flow's wording", () => {
    expect(refusalMessage(contractError("EvidenceUsed"))).toBe("This photo was already used for a claim.");
    expect(refusalMessage(contractError("PeriodLimit"))).toBe("This policy allows one claim every 90 days.");
    expect(refusalMessage(contractError("IsPaused"))).toBe("Claims are paused by the insurer right now.");
    expect(refusalMessage(new QorexError("declined", "x"))).toBe("You declined in QoreX. Nothing was sent.");
  });

  it("passes the service's plain-English errors through and hides raw ones", () => {
    expect(refusalMessage(Object.assign(new Error("This approval was already used. Sign a new one."), { name: "ApiError" }))).toBe(
      "This approval was already used. Sign a new one.",
    );
    expect(refusalMessage(new Error("0xdeadbeef"))).toBe("Something went wrong. Nothing was paid. Try again.");
  });
});
