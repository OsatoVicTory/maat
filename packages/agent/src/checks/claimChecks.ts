/**
 * Code checks applied to every decision before anything happens on chain.
 * The model proposes; these rules decide what the agent may actually do.
 */
import type { Decision } from "../decide/schema.ts";

export interface ClaimFacts {
  paused: boolean;
  status: "open" | "paid" | "review" | "rejected";
  /** Unix seconds the claim was filed and the cover started. */
  filedAt: number;
  coverStarts: number;
  /** Paid claims already in this policy's current period, and the product's limit. */
  claimsInPeriod: number;
  claimsPerPeriod: number;
  maxPayoutQor: number;
  /** Per-claim cap of the agent's spending rule, in QOR. */
  ruleCapQor: number;
}

export type Plan =
  | { kind: "pay"; amountQor: number }
  | { kind: "review" }
  | { kind: "reject"; why: "waitingPeriod" | "notCovered" }
  | { kind: "refuse"; why: "paused" | "closed" | "periodLimit" };

/** Checks that need no model; run before the model call to save AI credit. */
export function precheck(f: ClaimFacts): Plan | null {
  if (f.paused) return { kind: "refuse", why: "paused" };
  if (f.status !== "open") return { kind: "refuse", why: "closed" };
  if (f.filedAt < f.coverStarts) return { kind: "reject", why: "waitingPeriod" };
  if (f.claimsInPeriod >= f.claimsPerPeriod) return { kind: "refuse", why: "periodLimit" };
  return null;
}

/** What the agent does with the model's decision (null: no usable answer). */
export function plan(f: ClaimFacts, d: Decision | null): Plan {
  const early = precheck(f);
  if (early) return early;
  if (!d) return { kind: "review" };
  if (d.action === "reject") {
    // A rejection stands only when it is about cover; anything uncertain goes to a person.
    return d.reasonCode === "not_covered" ? { kind: "reject", why: "notCovered" } : { kind: "review" };
  }
  if (d.action === "review" || d.reasonCode !== "covered") return { kind: "review" };
  const amount = Math.round(d.amountQor * 1e6) / 1e6;
  if (!(amount > 0) || amount > f.maxPayoutQor || amount > f.ruleCapQor) return { kind: "review" };
  return { kind: "pay", amountQor: amount };
}
