import { describe, expect, it } from "vitest";

import { ZERO_HASH, logRanges, type ClaimRecord, type PoolEvent } from "../src/chain/pool";
import { featuredClaim, outcomeOf, untilUtcMidnight } from "../src/features/claims/claimView";
import { parseAmount, textPreview } from "../src/features/console/InsurerConsole";
import { photoProblem } from "../src/features/claims/FileClaim";
import { countdown, waitText } from "../src/features/policies/BuyPolicy";
import { groupAddress } from "../src/ui/AddressFull";
import { WALL_AT, barPercent, fmtQor } from "../src/ui/LimitMeter";
import { shortHash } from "../src/ui/Hash";
import { timeUntil } from "../src/features/dashboard/Dashboard";

const claim = (status: number, decisionHash: `0x${string}` = `0x${"1".repeat(64)}`): ClaimRecord => ({
  id: 1n,
  policyId: 1n,
  evidenceHash: `0x${"a".repeat(64)}`,
  filedAt: 100n,
  status,
  paid: 0n,
  decisionHash,
});

describe("claim outcome", () => {
  it("shows Paid only for a claim the contract records as paid", () => {
    expect(outcomeOf(claim(1))).toBe("open");
    expect(outcomeOf(claim(2))).toBe("paid");
    expect(outcomeOf(claim(3))).toBe("review");
    expect(outcomeOf(claim(4))).toBe("rejected");
  });
  it("tells an insurer-approved payout from an instant one", () => {
    expect(outcomeOf(claim(2, ZERO_HASH))).toBe("approved");
    const ev = { name: "ClaimPaid", args: { approved: true } } as unknown as PoolEvent;
    expect(outcomeOf(claim(2), ev)).toBe("approved");
  });
  it("features the latest instantly paid claim", () => {
    const snap = { claims: [{ ...claim(2), id: 1n }, { ...claim(2, ZERO_HASH), id: 2n }, { ...claim(4), id: 3n }] } as never;
    expect(featuredClaim(snap)?.id).toBe(1n);
  });
  it("counts down to the next 00:00 UTC", () => {
    expect(untilUtcMidnight(Date.UTC(2026, 11, 2, 14, 2))).toBe("in 9 h 58 min");
    expect(untilUtcMidnight(Date.UTC(2026, 11, 2, 23, 50))).toBe("in 10 min");
  });
});

describe("log ranges", () => {
  it("splits a block range into spans the RPC accepts", () => {
    expect(logRanges(1n, 25n, 10n)).toEqual([[1n, 10n], [11n, 20n], [21n, 25n]]);
    expect(logRanges(5n, 5n, 10n)).toEqual([[5n, 5n]]);
  });
});

describe("limit meter", () => {
  it("never fills past the wall", () => {
    expect(barPercent(3, 3)).toBeCloseTo(WALL_AT * 100);
    expect(barPercent(9, 3)).toBeCloseTo(WALL_AT * 100);
    expect(barPercent(0, 3)).toBe(0);
    expect(barPercent(1, 0)).toBe(0);
  });
  it("prints amounts without trailing zeros", () => {
    expect(fmtQor(3)).toBe("3");
    expect(fmtQor(2.5)).toBe("2.5");
    expect(fmtQor(0.125)).toBe("0.13");
  });
});

describe("display helpers", () => {
  it("groups addresses in fours and shortens hashes", () => {
    expect(groupAddress("0xabcdef0123")).toBe("0xab cdef 0123");
    expect(shortHash(`0x${"a".repeat(8)}${"b".repeat(48)}${"c".repeat(8)}`)).toBe("0xaaaa…cccc");
  });
  it("formats waits and countdowns", () => {
    expect(waitText(120)).toBe("2 minutes");
    expect(waitText(172800)).toBe("2 days");
    expect(countdown(1000 + 118, 1000 * 1000)).toBe("1:58");
    expect(countdown(1000, 1000 * 1000)).toBeNull();
    expect(timeUntil(1000 + 23 * 86400 + 5, 1000 * 1000)).toBe("in 23 days");
    expect(timeUntil(500, 1000 * 1000)).toBe("ended");
  });
});

describe("photo rules", () => {
  it("names the problem specifically", () => {
    expect(photoProblem({ name: "a.heic", type: "image/heic", size: 10 })).toBe("This file is a HEIC file. Choose a JPEG or PNG photo.");
    expect(photoProblem({ name: "a.jpg", type: "image/jpeg", size: 6 * 1024 * 1024 })).toBe("That's too large. Photos can be up to 5 MB.");
    expect(photoProblem({ name: "a.png", type: "image/png", size: 100 })).toBeNull();
  });
});

describe("insurer sheet", () => {
  it("accepts only a positive QOR amount", () => {
    expect(parseAmount("3")).toBe(3_000_000_000_000_000_000n);
    expect(parseAmount("0.5")).toBe(500_000_000_000_000_000n);
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("-1")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
  });
  it("hides the one-time number and expiry in the preview", () => {
    expect(textPreview("maat-v1|pause|9800|0xp|true|55|99")).toBe("maat-v1|pause|9800|0xp|true|<one-time number>|<expiry>");
  });
});
