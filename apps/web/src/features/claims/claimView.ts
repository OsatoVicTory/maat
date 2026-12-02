/**
 * Turns a claim's contract record and events into what the timeline shows.
 * A claim is shown as paid only when the contract's own record says Paid.
 */
import { ClaimStatus, ZERO_HASH, type ClaimRecord, type PoolEvent, type PoolSnapshot, type Policy, type Product } from "../../chain/pool";

export type Outcome = "paid" | "approved" | "review" | "rejected" | "open";

export interface Check {
  label: string;
  /** true passed, false failed, null can't be recomputed from public data. */
  ok: boolean | null;
  detail?: string;
}

export interface ClaimView {
  claim: ClaimRecord;
  policy?: Policy;
  product?: Product;
  outcome: Outcome;
  filed?: PoolEvent;
  decided?: PoolEvent;
  paidEvent?: PoolEvent;
  coverStarts?: number;
  checks: Check[];
  /** Seconds from filing to payment, from block times; only when both are known and under 10 minutes. */
  secondsToPay?: number;
}

export function outcomeOf(claim: ClaimRecord, paidEvent?: PoolEvent): Outcome {
  switch (claim.status) {
    case ClaimStatus.Paid:
      if (paidEvent) return paidEvent.args.approved ? "approved" : "paid";
      // The agent pays through the insurer's account and records its decision hash;
      // a payout the insurer approved by signature records none.
      return claim.decisionHash === ZERO_HASH ? "approved" : "paid";
    case ClaimStatus.Review:
      return "review";
    case ClaimStatus.Rejected:
      return "rejected";
    default:
      return "open";
  }
}

export function viewClaim(snap: PoolSnapshot, claim: ClaimRecord): ClaimView {
  const policy = snap.policies.get(claim.policyId);
  const product = policy ? snap.products.find((p) => p.id === policy.productId) : undefined;
  const mine = snap.events.filter((e) => e.claimId === claim.id);
  const filed = mine.find((e) => e.name === "ClaimFiled");
  const paidEvent = mine.find((e) => e.name === "ClaimPaid");
  const decided = mine.find((e) => e.name === "ReviewRequested" || e.name === "ClaimRejected") ?? paidEvent;
  const outcome = outcomeOf(claim, paidEvent);
  const coverStarts = policy && product ? Number(policy.start + product.waitSeconds) : undefined;
  const filedAt = Number(claim.filedAt);

  const checks: Check[] = [];
  if (coverStarts !== undefined) checks.push({ label: "Cover had started", ok: coverStarts <= filedAt });
  else checks.push({ label: "Cover had started", ok: null });
  // ClaimFiled exists only if the contract accepted the photo as unused.
  checks.push({ label: "Photo not used before", ok: true });
  if (claim.status === ClaimStatus.Paid && product) {
    const within = outcome === "approved" || claim.paid <= product.maxPayout;
    checks.push({ label: outcome === "approved" ? "Approved by the insurer's signature" : "Within this policy's limit", ok: within });
  }

  let secondsToPay: number | undefined;
  if (paidEvent && filed) {
    const s = paidEvent.time - filed.time;
    if (s >= 0 && s <= 600) secondsToPay = s;
  }
  return { claim, policy, product, outcome, filed, decided, paidEvent, coverStarts, checks, secondsToPay };
}

/** The claim to feature on the home page: the latest paid one, else the latest. */
export function featuredClaim(snap: PoolSnapshot): ClaimRecord | undefined {
  const paid = snap.claims.filter((c) => c.status === ClaimStatus.Paid && c.decisionHash !== ZERO_HASH);
  return paid.at(-1) ?? snap.claims.at(-1);
}

/** Instant payouts on claims filed since 00:00 UTC (a lower bound when payment times aren't readable). */
export function instantPaidToday(snap: PoolSnapshot, nowMs = Date.now()): bigint {
  const dayStart = BigInt(Math.floor(nowMs / 86_400_000) * 86_400);
  return snap.claims
    .filter((c) => c.filedAt >= dayStart && outcomeOf(c, snap.events.find((e) => e.name === "ClaimPaid" && e.claimId === c.id)) === "paid")
    .reduce((s, c) => s + c.paid, 0n);
}

/** Claims sent to the insurer and still waiting. */
export function openReviews(snap: PoolSnapshot): ClaimRecord[] {
  return snap.claims.filter((c) => c.status === ClaimStatus.Review);
}

export function utcTime(unix: number): string {
  return new Date(unix * 1000).toISOString().slice(11, 19);
}

export function utcDateTime(unix: number): string {
  const d = new Date(unix * 1000);
  return `${d.getUTCDate()} ${d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })} ${d.toISOString().slice(11, 16)} UTC`;
}

/** "in 9 h 58 min" until the next 00:00 UTC. */
export function untilUtcMidnight(nowMs = Date.now()): string {
  const left = 86_400_000 - (nowMs % 86_400_000);
  const h = Math.floor(left / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  return h > 0 ? `in ${h} h ${m} min` : `in ${m} min`;
}
