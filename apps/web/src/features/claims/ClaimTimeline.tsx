import { reply } from "@maat/agent/replies";
import { Check, Minus, X } from "lucide-react";
import type { ReactNode } from "react";
import { formatEther } from "viem";

import type { SpendingRule } from "../../chain/pool";
import { AddressFull } from "../../ui/AddressFull";
import { Hash } from "../../ui/Hash";
import { LimitMeter, fmtQor } from "../../ui/LimitMeter";
import { StatusPill } from "../../ui/StatusPill";
import { type ClaimView, untilUtcMidnight, utcDateTime, utcTime } from "./claimView";

/** The AI's answer, shown only in the holder's own session; it is kept off chain. */
export interface Assessment {
  reasonCode?: string;
  explanation?: string;
}

const REASON: Record<string, string> = {
  covered: "Covered",
  not_covered: "Not covered by this policy",
  unclear_photo: "Photo unclear",
  over_limit: "More than this policy pays",
  suspicious: "Needs a closer look",
};

const qor = (wei: bigint) => fmtQor(Number(formatEther(wei)));

function Step({ title, time, state, children, last }: { title: ReactNode; time?: number; state: "done" | "now" | "todo" | "fail"; children?: ReactNode; last?: boolean }) {
  const dot =
    state === "done" ? "bg-ink border-ink" : state === "fail" ? "bg-refused border-refused" : state === "now" ? "bg-review border-review dot-pulse" : "bg-paper border-rule";
  return (
    <li className="relative grid grid-cols-[20px_1fr] gap-x-3 pb-5 last:pb-0">
      {!last && <span aria-hidden className="absolute top-4 bottom-0 left-[9px] w-px bg-ink/25" />}
      <span aria-hidden className={`relative z-10 mt-1 size-[13px] translate-x-[3px] border-2 ${dot}`} />
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h4 className={`m-0 text-[15px] font-semibold ${state === "todo" ? "text-muted" : "text-ink"}`}>{title}</h4>
          {time ? (
            <time className="num font-mono text-[12px] text-muted" dateTime={new Date(time * 1000).toISOString()} title={new Date(time * 1000).toUTCString()}>
              {utcTime(time)} UTC
            </time>
          ) : null}
        </div>
        {children && <div className="mt-1.5 text-[14px] leading-6 text-ink">{children}</div>}
      </div>
    </li>
  );
}

function CheckRow({ ok, children }: { ok: boolean | null; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      {ok === true ? (
        <Check aria-hidden size={16} className="mt-1 shrink-0 text-paid" strokeWidth={2.5} />
      ) : ok === false ? (
        <X aria-hidden size={16} className="mt-1 shrink-0 text-refused" strokeWidth={2.5} />
      ) : (
        <Minus aria-hidden size={16} className="mt-1 shrink-0 text-muted" />
      )}
      <span>
        <span className="sr-only">{ok === true ? "Passed: " : ok === false ? "Failed: " : "Not available: "}</span>
        {children}
      </span>
    </li>
  );
}

/**
 * The claim timeline (filed → checks → decision → outcome) with the limit
 * meter at the decision step. Every element comes from the contract, its
 * events, or the holder's own assessment result.
 */
export function ClaimTimeline({
  view,
  rule,
  paidTodayQor,
  assessment,
  heading = "h3",
}: {
  view: ClaimView;
  rule: SpendingRule | null;
  paidTodayQor: number | null;
  assessment?: Assessment;
  heading?: "h2" | "h3";
}) {
  const { claim, policy, product, outcome } = view;
  const H = heading;
  const maxQor = product ? Number(formatEther(product.maxPayout)) : null;
  const capQor = maxQor !== null && rule ? Math.min(maxQor, rule.perClaimQor) : maxQor ?? rule?.perClaimQor ?? null;
  const paidQor = Number(formatEther(claim.paid));
  const filedTime = view.filed?.time ?? Number(claim.filedAt);
  const waitingFailed = view.coverStarts !== undefined && view.coverStarts > Number(claim.filedAt);
  const pill = outcome === "open" ? "open" : outcome;
  const accent = outcome === "paid" || outcome === "approved" ? "border-l-paid" : outcome === "review" ? "border-l-review" : outcome === "rejected" ? "border-l-refused" : "border-l-ink";

  return (
    <article className={`card border-l-4 ${accent}`} aria-label={`Claim ${claim.id}`}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/15 px-5 py-4 sm:px-6">
        <div>
          <p className="eyebrow m-0">Claim #{claim.id.toString()} · Policy #{claim.policyId.toString()}</p>
          <H className="title-card m-0 mt-1">Phone damage cover</H>
        </div>
        <StatusPill status={pill} />
      </header>

      <ol className="m-0 list-none px-5 py-5 sm:px-6">
        <Step title="Filed" time={filedTime} state="done">
          <span className="text-muted">Photo fingerprint </span>
          <Hash value={claim.evidenceHash} label="Photo fingerprint" />
        </Step>

        <Step title="Checks" state={waitingFailed ? "fail" : "done"}>
          <ul className="m-0 list-none space-y-0.5 p-0">
            {view.checks.map((c) => (
              <CheckRow key={c.label} ok={c.label === "Cover had started" ? !waitingFailed && c.ok : c.ok}>
                {c.label}
              </CheckRow>
            ))}
          </ul>
        </Step>

        {outcome === "open" && (
          <Step title="Checking…" state="now" last>
            <span className="text-muted">The AI adjuster is looking at the photo. Nothing is paid until the chain records it.</span>
          </Step>
        )}

        {(outcome === "paid" || outcome === "approved" || outcome === "review") && (
          <Step
            title={outcome === "paid" ? `Decision: pay ${fmtQor(paidQor)} QOR` : "Decision: sent to the insurer"}
            time={outcome === "paid" ? undefined : view.decided?.name === "ReviewRequested" ? view.decided.time : undefined}
            state="done"
          >
            {assessment?.reasonCode && (
              <p className="m-0 mb-2">
                <span className="eyebrow">The AI's assessment · </span>
                <span className="font-semibold">{REASON[assessment.reasonCode] ?? assessment.reasonCode}</span>
                {assessment.explanation && <span className="mt-1 line-clamp-2 block text-muted">“{assessment.explanation}”</span>}
              </p>
            )}
            {outcome === "paid" && (
              <div className="mt-2 space-y-3 border border-ink/10 bg-paper p-3">
                <LimitMeter label="This claim" value={paidQor} cap={capQor} tone="paid" />
                <LimitMeter
                  label="Today"
                  value={paidTodayQor}
                  cap={rule?.perDayQor ?? null}
                  tone="paid"
                  note={`The chain refuses any payout past the wall. Resets 00:00 UTC (${untilUtcMidnight()}).`}
                />
              </div>
            )}
            {outcome === "review" && <p className="m-0 text-muted">{reply("review")}</p>}
          </Step>
        )}

        {outcome === "review" && (
          <Step title="Insurer decides" state="now" last>
            <p className="m-0">This page updates when they decide. Keep your claim number: #{claim.id.toString()}.</p>
          </Step>
        )}

        {(outcome === "paid" || outcome === "approved") && (
          <Step
            title={outcome === "approved" ? `Paid ${fmtQor(paidQor)} QOR · approved by the insurer` : `Paid ${fmtQor(paidQor)} QOR`}
            time={view.paidEvent?.time}
            state="done"
            last
          >
            {policy && (
              <p className="m-0">
                <span className="text-muted">To </span>
                <AddressFull address={policy.holder} />
              </p>
            )}
            {outcome === "approved" && <p className="m-0 text-muted">The insurer signed this approval with their post-quantum (ML-DSA) key.</p>}
            {view.secondsToPay !== undefined && <p className="m-0 num">About {view.secondsToPay} s after filing.</p>}
            {view.paidEvent ? (
              <p className="m-0">
                <span className="text-muted">Transaction </span>
                <Hash value={view.paidEvent.tx} label="Transaction" />
              </p>
            ) : (
              <p className="m-0 text-muted">Recorded as paid in the pool contract's claim record.</p>
            )}
            {claim.decisionHash !== `0x${"0".repeat(64)}` && (
              <p className="m-0">
                <span className="text-muted">Decision fingerprint </span>
                <Hash value={claim.decisionHash} label="Decision fingerprint" />
              </p>
            )}
          </Step>
        )}

        {outcome === "rejected" && (
          <Step title="Rejected" time={view.decided?.time} state="fail" last>
            <p className="m-0 font-semibold text-refused">
              {waitingFailed && view.coverStarts !== undefined ? reply("waitingPeriod", { coverStarts: view.coverStarts }) : reply("reject")}
            </p>
            {view.decided && (
              <p className="m-0">
                <span className="text-muted">Transaction </span>
                <Hash value={view.decided.tx} label="Transaction" />
              </p>
            )}
          </Step>
        )}
      </ol>
      {maxQor !== null && (
        <footer className="border-t border-ink/15 px-5 py-3 font-mono text-[11px] uppercase tracking-[0.14em] text-muted sm:px-6">
          Filed {utcDateTime(filedTime)} · pays up to {fmtQor(maxQor)} QOR per claim
        </footer>
      )}
    </article>
  );
}
