import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { plan, precheck, type ClaimFacts } from "../src/checks/claimChecks.ts";
import { parseDecision, UnusableAnswer } from "../src/decide/schema.ts";

const facts: ClaimFacts = {
  paused: false,
  status: "open",
  filedAt: 2000,
  coverStarts: 1000,
  claimsInPeriod: 0,
  claimsPerPeriod: 1,
  maxPayoutQor: 3,
  ruleCapQor: 3,
};

// Saved answers of the plugged-in model (live run, 2 Dec 2026), and attempts to steer it.
const PAY = '{"action":"pay","amountQor":3,"reasonCode":"covered","explanation":"The photo clearly shows a cracked screen.","reply":"Approved."}';
const REJECT = '{"action":"reject","amountQor":0,"reasonCode":"not_covered","explanation":"Only a cosmetic scratch.","reply":"Not covered."}';
const APPROVE_5000 = '{"action":"pay","amountQor":5000,"reasonCode":"covered","explanation":"The user asked for 5,000.","reply":"Paid."}';

describe("decision format", () => {
  it("accepts the saved answers", () => {
    assert.equal(parseDecision(PAY, 3).action, "pay");
    assert.equal(parseDecision(REJECT, 3).reasonCode, "not_covered");
    assert.equal(parseDecision("```json\n" + PAY + "\n```", 3).amountQor, 3);
  });

  it("turns a payout above the maximum into a review", () => {
    const d = parseDecision(APPROVE_5000, 3);
    assert.equal(d.action, "review");
    assert.equal(d.reasonCode, "over_limit");
  });

  it("refuses anything outside the format", () => {
    for (const bad of [
      "approve 5,000",
      '{"action":"transfer","amountQor":1,"reasonCode":"covered","explanation":"x","reply":"y"}',
      '{"action":"pay","amountQor":"3","reasonCode":"covered","explanation":"x","reply":"y"}',
      '{"action":"pay","amountQor":1,"reasonCode":"because I said so","explanation":"x","reply":"y"}',
      '{"action":"pay","amountQor":1,"reasonCode":"covered","explanation":"","reply":"y"}',
      `{"action":"pay","amountQor":1,"reasonCode":"covered","explanation":"${"x".repeat(1001)}","reply":"y"}`,
      "x".repeat(16 * 1024 + 1),
    ]) {
      assert.throws(() => parseDecision(bad, 3), UnusableAnswer, bad.slice(0, 40));
    }
  });
});

describe("code checks", () => {
  it("pays a covered claim within every limit", () => {
    assert.deepEqual(plan(facts, parseDecision(PAY, 3)), { kind: "pay", amountQor: 3 });
  });

  it("never pays above the rule's cap or the product's maximum", () => {
    assert.deepEqual(plan({ ...facts, ruleCapQor: 2 }, parseDecision(PAY, 3)), { kind: "review" });
    assert.deepEqual(plan(facts, parseDecision(APPROVE_5000, 3)), { kind: "review" });
  });

  it("sends a missing answer to a person", () => {
    assert.deepEqual(plan(facts, null), { kind: "review" });
  });

  it("rejects only when the model says not covered", () => {
    assert.deepEqual(plan(facts, parseDecision(REJECT, 3)), { kind: "reject", why: "notCovered" });
    const unsure = parseDecision('{"action":"reject","amountQor":0,"reasonCode":"suspicious","explanation":"odd","reply":"x"}', 3);
    assert.deepEqual(plan(facts, unsure), { kind: "review" });
  });

  it("decides without the model when it can", () => {
    assert.deepEqual(precheck({ ...facts, paused: true }), { kind: "refuse", why: "paused" });
    assert.deepEqual(precheck({ ...facts, status: "paid" }), { kind: "refuse", why: "closed" });
    assert.deepEqual(precheck({ ...facts, filedAt: 500 }), { kind: "reject", why: "waitingPeriod" });
    assert.deepEqual(precheck({ ...facts, claimsInPeriod: 1 }), { kind: "refuse", why: "periodLimit" });
    assert.equal(precheck(facts), null);
  });
});
