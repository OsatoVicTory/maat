import { reply } from "@maat/agent/replies";
import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { formatEther } from "viem";

import type { PoolEvent, PoolSnapshot } from "../../chain/pool";
import { Hash } from "../../ui/Hash";
import { fmtQor } from "../../ui/LimitMeter";
import { StatusPill, type Status } from "../../ui/StatusPill";
import { utcTime, viewClaim, type ClaimView } from "../claims/claimView";

const qor = (wei: unknown) => fmtQor(Number(formatEther(wei as bigint)));

function claimLine(v: ClaimView): { status: Status; title: string; detail: string } {
  const amount = fmtQor(Number(formatEther(v.claim.paid)));
  switch (v.outcome) {
    case "paid":
      return { status: "paid", title: `Paid ${amount} QOR`, detail: "paid by the AI agent inside the chain's limits" };
    case "approved":
      return { status: "approved", title: `Paid ${amount} QOR`, detail: "approved by the insurer's post-quantum signature" };
    case "review":
      return { status: "review", title: "With the insurer", detail: "sent for review" };
    case "rejected":
      return {
        status: "rejected",
        title: "Rejected",
        detail: v.coverStarts !== undefined && v.coverStarts > Number(v.claim.filedAt) ? "filed before cover started" : "not covered",
      };
    default:
      return { status: "open", title: "Checking…", detail: "filed; waiting for the assessment" };
  }
}

/** One row per claim, latest first, from the pool contract's claim records. */
export function ClaimRows({ snap, limit = 5 }: { snap: PoolSnapshot; limit?: number }) {
  const rows = [...snap.claims].reverse().slice(0, limit).map((c) => viewClaim(snap, c));
  if (rows.length === 0) return <p className="py-6 text-muted">No claims yet. Be the first: file a test claim.</p>;
  return (
    <ul className="m-0 list-none divide-y divide-ink/15 border-y border-ink/15 p-0">
      {rows.map((v) => {
        const l = claimLine(v);
        const time = v.decided?.time ?? v.filed?.time ?? Number(v.claim.filedAt);
        return (
          <li key={v.claim.id.toString()}>
            <Link
              to={`/claims/${v.claim.id}`}
              className="group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-4 text-ink no-underline sm:grid-cols-[230px_110px_1fr_auto]"
            >
              <span className="flex items-center gap-3">
                <StatusPill status={l.status} label={l.status === "approved" ? "Paid" : undefined} />
                <span className="num font-semibold">{l.title === "With the insurer" || l.title === "Rejected" || l.title === "Checking…" ? "" : l.title}</span>
              </span>
              <span className="order-3 font-mono text-[12px] uppercase tracking-[0.12em] text-muted sm:order-none">Claim #{v.claim.id.toString()}</span>
              <span className="order-4 col-span-2 text-[14px] text-muted sm:order-none sm:col-span-1">
                {l.detail} · <time className="num">{utcTime(time)} UTC</time>
              </span>
              <ArrowUpRight aria-hidden size={18} className="row-span-1 text-ink transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function eventText(e: PoolEvent): { status: Status; title: string; detail: string } {
  switch (e.name) {
    case "ClaimFiled":
      return { status: "info", title: "Claim filed", detail: "photo fingerprint recorded" };
    case "ClaimPaid":
      return e.args.approved
        ? { status: "approved", title: `Paid ${qor(e.args.amount)} QOR`, detail: "approved by the insurer's signature" }
        : { status: "paid", title: `Paid ${qor(e.args.amount)} QOR`, detail: "instant payout" };
    case "ReviewRequested":
      return { status: "review", title: "Sent to the insurer", detail: reply("review") };
    case "ClaimRejected":
      return { status: "rejected", title: "Rejected", detail: "decision recorded on chain" };
    case "Paused":
      return e.args.paused
        ? { status: "paused", title: "Payouts paused", detail: "by the insurer's signed instruction" }
        : { status: "info", title: "Payouts resumed", detail: "by the insurer's signed instruction" };
    case "PolicyBought":
      return { status: "info", title: "Policy bought", detail: `policy #${String(e.args.policyId)}` };
    case "ProductCreated":
      return { status: "info", title: "Product created", detail: `premium ${qor(e.args.premium)} QOR · pays up to ${qor(e.args.maxPayout)} QOR` };
    default:
      return { status: "info", title: e.name, detail: "" };
  }
}

/** The pool contract's events, latest first, as a real table. */
export function EventTable({ snap, limit = 12 }: { snap: PoolSnapshot; limit?: number }) {
  const rows = [...snap.events].reverse().slice(0, limit);
  if (rows.length === 0) return <p className="py-6 text-muted">No claims yet.</p>;
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full border-collapse text-left text-[14px]">
        <caption className="sr-only">Latest events of the pool contract on QoreChain testnet</caption>
        <thead>
          <tr className="border-y border-ink bg-bone">
            {["Time (UTC)", "Claim", "Event", "Detail", "Transaction"].map((h, i) => (
              <th key={h} scope="col" className={`px-3 py-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.14em] ${i === 3 ? "hidden md:table-cell" : ""} ${i === 0 ? "hidden sm:table-cell" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => {
            const t = eventText(e);
            return (
              <tr key={`${e.tx}-${e.logIndex}`} className="border-b border-ink/15 align-middle">
                <td className="num hidden px-2 py-2.5 sm:px-3 font-mono text-[13px] whitespace-nowrap sm:table-cell">{utcTime(e.time)}</td>
                <td className="px-2 py-2.5 sm:px-3 font-mono text-[13px]">
                  {e.claimId !== undefined ? (
                    <Link className="text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-crimson" to={`/claims/${e.claimId}`}>
                      #{e.claimId.toString()}
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-2 py-2.5 sm:px-3">
                  <span className="flex items-center gap-2 whitespace-nowrap">
                    <StatusPill status={t.status} label={t.title} />
                  </span>
                  <span className="num mt-1 block font-mono text-[11px] text-muted sm:hidden">{utcTime(e.time)} UTC</span>
                </td>
                <td className="hidden px-2 py-2.5 sm:px-3 text-muted md:table-cell">{t.detail}</td>
                <td className="px-2 py-2.5 sm:px-3">
                  <Hash value={e.tx} label="Transaction" testnet={false} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
