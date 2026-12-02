import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { formatEther } from "viem";

import { POOL_ADDRESS } from "../../chain/generated/contracts";
import { usePool } from "../../chain/usePool";
import { AddressFull } from "../../ui/AddressFull";
import { LimitMeter, fmtQor } from "../../ui/LimitMeter";
import { Notice } from "../../ui/Notice";
import { StatusPill } from "../../ui/StatusPill";
import { instantPaidToday, openReviews, outcomeOf, untilUtcMidnight } from "../claims/claimView";
import { ClaimRows, EventTable } from "./EventLedger";

interface Status {
  paused: boolean;
  reserveQor: string;
  perClaimQor: number | null;
  perDayQor: number | null;
  linkExpiryUnix: string | null;
  window: { found: boolean; live?: boolean; remainingBlocks?: string; remainingTxs?: string };
}

/** "in 23 days" / "in 5 h" until a unix time. */
export function timeUntil(unix: number, nowMs = Date.now()): string {
  const s = unix - nowMs / 1000;
  if (s <= 0) return "ended";
  if (s >= 86_400) return `in ${Math.floor(s / 86_400)} days`;
  if (s >= 3600) return `in ${Math.floor(s / 3600)} h`;
  return `in ${Math.max(1, Math.floor(s / 60))} min`;
}

function Tile({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card card-pad flex flex-col" aria-label={title}>
      <h2 className="eyebrow m-0 border-b border-ink pb-2 text-ink">{title}</h2>
      <div className="mt-4 flex-1 space-y-3 text-[14px] leading-6">{children}</div>
    </section>
  );
}

export function Dashboard() {
  const pool = usePool();
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/status")
      .then(async (r) => (r.ok ? setStatus((await r.json()) as Status) : setError("The agent's status isn't available.")))
      .catch(() => setError("The agent's status isn't available."));
  }, []);

  const snap = pool.data;
  const rule = snap?.rule ?? (status && status.perClaimQor !== null && status.perDayQor !== null ? { perClaimQor: status.perClaimQor, perDayQor: status.perDayQor } : null);
  const today = snap ? Number(formatEther(instantPaidToday(snap))) : null;
  const reserve = snap ? Number(formatEther(snap.reserve)) : null;
  const reviews = snap ? openReviews(snap) : [];
  const maxPayout = snap?.products.find((p) => p.active)?.maxPayout;
  const reviewNeed = maxPayout !== undefined ? Number(formatEther(maxPayout)) * reviews.length : null;
  const counts = snap
    ? snap.claims.reduce(
        (a, c) => {
          const o = outcomeOf(c, snap.events.find((e) => e.name === "ClaimPaid" && e.claimId === c.id));
          a[o] += 1;
          return a;
        },
        { paid: 0, approved: 0, review: 0, rejected: 0, open: 0 },
      )
    : null;
  const linkEnds = status?.linkExpiryUnix ? Number(status.linkExpiryUnix) : null;
  const capReached = rule && today !== null && today >= rule.perDayQor;

  return (
    <div className="shell py-10 sm:py-14">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow-accent m-0">[ Dashboard · Phone damage cover pool ]</p>
          <h1 className="title-page m-0 mt-2">Inside its limits?</h1>
          <p className="mt-3 mb-0 max-w-2xl text-muted">The agent's limits, the reserve and every claim, read live from QoreChain testnet. Anyone can read this page.</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          {snap && <StatusPill status={snap.paused ? "paused" : "paid"} label={snap.paused ? "Payouts paused" : "Payouts open"} />}
          {snap && <p className="m-0 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Updated {new Date(snap.readAt).toISOString().slice(11, 19)} UTC</p>}
          <Link to="/insurer" className="link">
            See open reviews →
          </Link>
        </div>
      </div>

      <div className="mt-6 space-y-3">
        {pool.isError && <Notice kind="error">Couldn't reach QoreChain testnet. Check your connection and try again.</Notice>}
        {capReached && <Notice kind="review">Today's limit is reached. Instant payouts resume at 00:00 UTC.</Notice>}
        {linkEnds !== null && linkEnds * 1000 < Date.now() && (
          <Notice kind="error">Agent link ended {new Date(linkEnds * 1000).toUTCString().slice(5, 22)} UTC. Instant payouts are off until you re-link with the setup tool.</Notice>
        )}
        {linkEnds !== null && linkEnds * 1000 >= Date.now() && linkEnds * 1000 - Date.now() < 3 * 86_400_000 && (
          <Notice kind="review">Agent link ends {timeUntil(linkEnds)}. Re-link with the setup tool.</Notice>
        )}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <Tile title="Today's instant payouts">
          {pool.isLoading ? (
            <div className="skeleton h-16" />
          ) : (
            <LimitMeter label="Paid today" value={today} cap={rule?.perDayQor ?? null} note={`Resets 00:00 UTC (${untilUtcMidnight()}).`} />
          )}
          <p className="m-0">
            Per claim: up to <span className="num font-semibold">{rule ? `${fmtQor(rule.perClaimQor)} QOR` : "—"}</span>
          </p>
          <p className="m-0 text-[13px] text-muted">Limits from the spending rule on the agent's key. Today's figure sums instant payouts on claims filed since 00:00 UTC.</p>
        </Tile>
        <Tile title="Reserve">
          {pool.isLoading ? (
            <div className="skeleton h-16" />
          ) : (
            <LimitMeter
              label="Pool balance"
              value={reserve}
              cap={reserve !== null && reviewNeed ? Math.max(reserve, reviewNeed) : null}
              tone="ink"
              valueText={reserve !== null ? `${fmtQor(reserve)} QOR` : "Unavailable"}
              note={
                reviewNeed !== null
                  ? reviews.length
                    ? `Open reviews could need up to ${fmtQor(reviewNeed)} QOR at the policy's maximum.`
                    : "No open reviews need the reserve now."
                  : undefined
              }
            />
          )}
          <p className="m-0 text-[13px] text-muted">Approved claims are paid from here with the insurer's signature.</p>
        </Tile>
        <Tile title="Agent">
          {error && !status ? (
            <p className="m-0 text-muted">Unavailable: the agent's status service isn't reachable from here. The limits on the left are read from the chain.</p>
          ) : !status ? (
            <div className="skeleton h-16" />
          ) : (
            <>
              <p className="m-0">
                Link {linkEnds ? <>ends <strong>{timeUntil(linkEnds)}</strong></> : <strong>not linked</strong>}
              </p>
              <p className="m-0">
                Window:{" "}
                {status.window.found && status.window.live ? (
                  <span className="num">
                    {status.window.remainingTxs} transactions, {status.window.remainingBlocks} blocks left
                  </span>
                ) : (
                  "closed (renewed on the next action)"
                )}
              </p>
            </>
          )}
        </Tile>
      </div>

      {counts && (
        <dl className="mt-6 grid grid-cols-2 border-y border-ink sm:grid-cols-4">
          {[
            ["Paid instantly", counts.paid],
            ["Approved by the insurer", counts.approved],
            ["With the insurer", counts.review],
            ["Rejected", counts.rejected],
          ].map(([k, v], i) => (
            <div key={k} className={`px-4 py-4 ${i ? "sm:border-l" : ""} ${i % 2 ? "border-l" : ""} ${i > 1 ? "border-t sm:border-t-0" : ""} border-ink/15`}>
              <dt className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{k}</dt>
              <dd className="m-0 mt-1 font-serif text-[2.25rem] font-black leading-none num">{v}</dd>
            </div>
          ))}
        </dl>
      )}

      <section className="mt-14" aria-labelledby="claims">
        <h2 id="claims" className="title-section m-0">
          Claims
        </h2>
        <p className="mt-2 text-[14px] text-muted">From the pool contract's claim records, latest first.</p>
        <div className="mt-4">{snap ? <ClaimRows snap={snap} limit={50} /> : <div className="skeleton h-40" />}</div>
      </section>

      <section className="mt-14" aria-labelledby="events">
        <h2 id="events" className="title-section m-0">
          Latest events
        </h2>
        <p className="mt-2 text-[14px] text-muted">
          The pool contract's own events. Instant payouts run through the insurer's account under the agent's spending rule; they show in
          the claim records above.
        </p>
        <div className="mt-4">{snap ? <EventTable snap={snap} limit={20} /> : <div className="skeleton h-40" />}</div>
      </section>

      <p className="mt-10 text-[14px] text-muted">
        Pool contract <AddressFull address={POOL_ADDRESS} />
      </p>
    </div>
  );
}
