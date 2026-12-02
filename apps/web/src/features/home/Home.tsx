import { reply } from "@maat/agent/replies";
import { ArrowRight, Check, CircleDashed, ShieldCheck, X } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { formatEther } from "viem";

import type { PoolSnapshot } from "../../chain/pool";
import { usePool } from "../../chain/usePool";
import { Hash } from "../../ui/Hash";
import { LimitMeter, fmtQor } from "../../ui/LimitMeter";
import { Notice } from "../../ui/Notice";
import { StatusPill } from "../../ui/StatusPill";
import { featuredClaim, instantPaidToday, untilUtcMidnight, utcDateTime, utcTime, viewClaim, type ClaimView } from "../claims/claimView";
import { ClaimRows } from "../dashboard/EventLedger";

const qor = (wei: bigint) => fmtQor(Number(formatEther(wei)));

function SectionHead({ index, title, aside }: { index: string; title: string; aside?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div>
        <p className="eyebrow-accent m-0">[ {index} ]</p>
        <h2 className="title-section m-0 mt-2">{title}</h2>
      </div>
      {aside}
    </div>
  );
}

function Column({ n, title, time, children, tone = "ink" }: { n: string; title: string; time?: string; children: ReactNode; tone?: "ink" | "paid" | "refused" | "review" }) {
  const bar = { ink: "bg-ink", paid: "bg-paid", refused: "bg-refused", review: "bg-review" }[tone];
  return (
    <li className="relative flex flex-col border-ink/15 pt-6 md:border-l md:px-6 md:first:border-l-0 md:first:pl-0">
      <span aria-hidden className={`absolute top-0 left-0 h-[3px] w-10 ${bar} md:left-6 md:first:left-0`} />
      <p className="m-0 flex items-baseline justify-between gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
        <span>{n}</span>
        {time && <time className="num">{time}</time>}
      </p>
      <h3 className="m-0 mt-2 font-serif text-[1.35rem] font-bold leading-tight">{title}</h3>
      <div className="mt-3 flex-1 text-[14px] leading-6">{children}</div>
    </li>
  );
}

/** The hero's key visual: the latest real claim's timeline, laid out wide, with the limit meter at the decision. */
function HeroVisual({ snap, view }: { snap: PoolSnapshot; view: ClaimView }) {
  const { claim, product, outcome } = view;
  const paid = Number(formatEther(claim.paid));
  const maxQor = product ? Number(formatEther(product.maxPayout)) : null;
  const cap = maxQor !== null && snap.rule ? Math.min(maxQor, snap.rule.perClaimQor) : maxQor;
  const today = Number(formatEther(instantPaidToday(snap)));
  const filedTime = view.filed?.time ?? Number(claim.filedAt);
  const isPaid = outcome === "paid" || outcome === "approved";
  return (
    <figure className="m-0">
      <Link to={`/claims/${claim.id}`} className="group block border border-ink bg-card text-ink no-underline shadow-[10px_10px_0_0_#111111]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink bg-ink px-5 py-3 text-paper sm:px-8">
          <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-[0.18em]">
            Claim #{claim.id.toString()} · Phone damage cover · Policy #{claim.policyId.toString()}
          </p>
          <span className="flex items-center gap-3">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-paper/75">Open the claim</span>
            <ArrowRight aria-hidden size={16} className="transition-transform group-hover:translate-x-1" />
          </span>
        </div>
        <ol className="m-0 grid list-none gap-6 px-5 pt-4 pb-7 sm:px-8 md:grid-cols-4 md:gap-0">
          <Column n="01 · Filed" title="Photo in, claim filed" time={`${utcTime(filedTime)} UTC`}>
            <p className="m-0 text-muted">Only the photo's fingerprint goes on chain:</p>
            <p className="m-0 mt-1 font-mono text-[13px] break-all">
              {claim.evidenceHash.slice(0, 10)}…{claim.evidenceHash.slice(-6)}
            </p>
          </Column>
          <Column n="02 · Checks" title="Rules, not opinions">
            <ul className="m-0 list-none space-y-1 p-0">
              {view.checks.map((c) => (
                <li key={c.label} className="flex items-start gap-2">
                  {c.ok ? <Check aria-hidden size={16} className="mt-1 shrink-0 text-paid" strokeWidth={2.5} /> : <X aria-hidden size={16} className="mt-1 shrink-0 text-refused" />}
                  <span>
                    <span className="sr-only">{c.ok ? "Passed: " : "Failed: "}</span>
                    {c.label}
                  </span>
                </li>
              ))}
            </ul>
          </Column>
          <Column n="03 · Decision" title={isPaid ? `Pay ${fmtQor(paid)} QOR` : outcome === "review" ? "To the insurer" : outcome === "rejected" ? "Rejected" : "Checking…"} tone={isPaid ? "paid" : outcome === "rejected" ? "refused" : "review"}>
            <div className="space-y-3">
              <LimitMeter label="This claim" value={isPaid ? paid : 0} cap={cap} compact />
              <LimitMeter label="Today" value={today} cap={snap.rule?.perDayQor ?? null} compact />
              <p className="m-0 flex items-start gap-1.5 text-[13px] leading-5 text-muted">
                <span aria-hidden className="mt-1 inline-block h-3 w-[3px] shrink-0 bg-ink" />
                The wall is the limit: the chain refuses anything past it.
              </p>
            </div>
          </Column>
          <Column
            n="04 · Outcome"
            title={isPaid ? `Paid ${fmtQor(paid)} QOR` : outcome === "review" ? "With the insurer" : outcome === "rejected" ? "Rejected" : "Waiting"}
            tone={isPaid ? "paid" : outcome === "rejected" ? "refused" : "review"}
          >
            <StatusPill status={outcome === "open" ? "open" : outcome} />
            <p className="m-0 mt-3 text-muted">
              {outcome === "paid"
                ? "Paid by the AI agent from the insurer's account, inside the per-claim and daily limits on its key."
                : outcome === "approved"
                  ? "Approved with the insurer's post-quantum (ML-DSA) signature."
                  : outcome === "review"
                    ? reply("review")
                    : outcome === "rejected"
                      ? "The decision is recorded on chain."
                      : "Nothing is paid until the chain records it."}
            </p>
            {claim.decisionHash !== `0x${"0".repeat(64)}` && (
              <p className="m-0 mt-2 font-mono text-[12px] text-muted">
                Decision {claim.decisionHash.slice(0, 8)}…{claim.decisionHash.slice(-4)}
              </p>
            )}
          </Column>
        </ol>
        <dl className="m-0 grid grid-cols-2 border-t border-ink bg-bone md:grid-cols-4">
          {[
            ["Pays up to", maxQor !== null ? `${fmtQor(maxQor)} QOR per claim` : "—", "pool contract"],
            ["Agent's daily limit", snap.rule ? `${fmtQor(snap.rule.perDayQor)} QOR per UTC day` : "Unavailable", "spending rule on chain"],
            ["Reserve for approvals", `${qor(snap.reserve)} QOR`, "pool balance"],
            ["Larger claims", "Insurer signs", "ML-DSA, checked by the contract"],
          ].map(([k, v, src], i) => (
            <div key={k} className={`px-5 py-4 sm:px-8 ${i % 2 ? "border-l border-ink/15" : ""} ${i > 1 ? "border-t border-ink/15 md:border-t-0" : ""} md:border-l md:first:border-l-0`}>
              <dt className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-muted">{k}</dt>
              <dd className="m-0 mt-1 num font-serif text-[1.15rem] font-bold">{v}</dd>
              <dd className="m-0 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">{src}</dd>
            </div>
          ))}
        </dl>
      </Link>
      <figcaption className="mt-5 text-center font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
        Real testnet claim · read live from the pool contract · filed {utcDateTime(filedTime)}
      </figcaption>
    </figure>
  );
}

function HeroFallback({ state }: { state: "loading" | "error" | "empty" }) {
  const steps = ["Filed", "Checks", "Decision", "Outcome"];
  return (
    <div className="border border-ink bg-card shadow-[10px_10px_0_0_#111111]">
      <div className="border-b border-ink bg-ink px-5 py-3 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-paper sm:px-8">
        {state === "empty" ? "Demo replay · no real claims yet" : state === "error" ? "How a claim moves" : "Reading the latest testnet claim…"}
      </div>
      <ol className="m-0 grid list-none gap-6 px-5 py-7 sm:px-8 md:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s} className="border-t-[3px] border-ink pt-4">
            <p className="eyebrow m-0">0{i + 1}</p>
            <p className="m-0 mt-1 font-serif text-[1.35rem] font-bold">{s}</p>
            {state === "loading" && <div className="skeleton mt-3 h-16" />}
          </li>
        ))}
      </ol>
      {state === "error" && (
        <div className="px-5 pb-6 sm:px-8">
          <Notice kind="error">Couldn't reach QoreChain testnet. Try again.</Notice>
        </div>
      )}
    </div>
  );
}

export function Home() {
  const pool = usePool();
  const snap = pool.data;
  const featured = snap ? featuredClaim(snap) : undefined;
  const product = snap?.products.find((p) => p.active);
  const today = snap ? Number(formatEther(instantPaidToday(snap))) : null;
  const maxQor = product ? Number(formatEther(product.maxPayout)) : null;

  return (
    <>
      <section className="grid-paper overflow-hidden border-b border-ink/15">
        <div className="shell pt-7 pb-20 text-center sm:pt-28">
          <p className="eyebrow m-0">AI claims agent · QoreChain testnet</p>
          <h1 className="display m-0 mt-3 text-[4.5rem] leading-[0.85] sm:mt-4 sm:text-[9rem] lg:text-[11rem]">Maat</h1>
          <p className="mx-auto mt-4 max-w-3xl font-serif text-[1.4rem] leading-[1.15] font-bold sm:mt-6 sm:text-[2.35rem]">
            Small claims, paid in seconds. <span className="text-crimson">Within limits the chain enforces.</span>
          </p>
          <p className="mx-auto mt-3 max-w-2xl text-[15px] leading-6 text-muted sm:mt-5 sm:text-[17px] sm:leading-7">
            An AI adjuster checks a phone-damage claim and its photo; the chain refuses any payout past the policy's limit. Larger or unclear
            claims go to the insurer.
          </p>
          <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:mt-8 sm:flex-row sm:gap-8">
            <Link to="/cover" className="btn-primary w-full no-underline sm:w-auto">
              File a test claim <ArrowRight aria-hidden size={16} />
            </Link>
            <Link to="/dashboard" className="link">
              See the insurer's view →
            </Link>
          </div>
          <div className="mx-auto mt-6 max-w-[1180px] text-left sm:mt-20">
            {pool.isLoading ? (
              <HeroFallback state="loading" />
            ) : pool.isError || !snap ? (
              <HeroFallback state="error" />
            ) : featured ? (
              <HeroVisual snap={snap} view={viewClaim(snap, featured)} />
            ) : (
              <HeroFallback state="empty" />
            )}
          </div>
        </div>
      </section>

      <section className="shell py-16 sm:py-24" aria-labelledby="live">
        <SectionHead
          index="01 / Live on QoreChain testnet"
          title="The latest claims, from the contract"
          aside={
            <Link to="/dashboard" className="link self-start sm:self-end">
              All claims and events →
            </Link>
          }
        />
        <span id="live" className="sr-only">
          Latest claims
        </span>
        {pool.isLoading && (
          <div className="space-y-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="skeleton h-12" />
            ))}
          </div>
        )}
        {pool.isError && (
          <Notice kind="error" action={<button className="btn-secondary" onClick={() => void pool.refetch()}>Try again</button>}>
            Couldn't reach QoreChain testnet. Check your connection and try again.
          </Notice>
        )}
        {snap && <ClaimRows snap={snap} />}
        <p className="mt-4 text-[13px] text-muted">
          Each row is the pool contract's own record. A same-photo attempt or an instruction typed into a claim never reaches the chain as a
          claim, so it isn't listed here; try them below.
        </p>
        <div className="ruler mt-14" aria-hidden />
      </section>

      <section className="bg-ink text-paper" aria-labelledby="how">
        <div className="shell py-16 sm:py-24">
          <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-crimson-light">[ 02 / How it works ]</p>
          <h2 id="how" className="title-section m-0 mt-2">
            Fast when it's safe. A person otherwise.
          </h2>
          <ol className="m-0 mt-10 grid list-none gap-0 p-0 md:grid-cols-3">
            {[
              ["1", "Buy a policy", `Pay ${product ? qor(product.premium) : "the"} QOR once. Cover starts after a short waiting period.`],
              ["2", "File with a photo", "Your photo is stored privately; only its fingerprint goes on chain, and each photo can be used once."],
              ["3", "Checks, then the AI's assessment", "Code checks the cover and the photo first; then the AI adjuster looks at the damage."],
            ].map(([n, t, d]) => (
              <li key={n} className="border-t border-paper/25 py-6 md:border-t-0 md:border-l md:px-6 md:first:border-l-0 md:first:pl-0">
                <p className="m-0 font-serif text-[3rem] font-black leading-none text-crimson">{n}</p>
                <p className="m-0 mt-3 font-serif text-[1.3rem] font-bold">{t}</p>
                <p className="m-0 mt-2 text-[15px] leading-6 text-paper/80">{d}</p>
              </li>
            ))}
          </ol>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="border border-paper/25 p-6">
              <p className="m-0 flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.16em]">
                <Check aria-hidden size={16} /> Within the limits
              </p>
              <p className="m-0 mt-3 font-serif text-[1.6rem] font-bold">Paid now</p>
              <p className="m-0 mt-2 text-[15px] leading-6 text-paper/80">
                The agent pays up to {maxQor !== null ? `${fmtQor(maxQor)} QOR` : "the policy's limit"} from the insurer's account. The chain checks
                the per-claim and daily limits on the agent's key before any QOR moves.
              </p>
            </div>
            <div className="border border-paper/25 p-6">
              <p className="m-0 flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.16em]">
                <CircleDashed aria-hidden size={16} /> Unclear or larger
              </p>
              <p className="m-0 mt-3 font-serif text-[1.6rem] font-bold">The insurer decides</p>
              <p className="m-0 mt-2 text-[15px] leading-6 text-paper/80">
                A person looks at the claim. A payout from the reserve needs the insurer's post-quantum (ML-DSA) signature, which the contract
                verifies.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="shell py-16 sm:py-24" aria-labelledby="limits">
        <SectionHead index="03 / The limits" title="What refuses, and who enforces it" />
        <span id="limits" className="sr-only">
          The limits
        </span>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="card card-pad space-y-5">
            <LimitMeter
              label="Per claim"
              value={null}
              cap={snap?.rule?.perClaimQor ?? null}
              valueText={snap?.rule ? `up to ${fmtQor(snap.rule.perClaimQor)} QOR` : snap ? "Unavailable" : "…"}
              note="Spending rule on the agent's key, plus the policy's maximum in the contract."
            />
            <LimitMeter
              label="Today (instant payouts)"
              value={today}
              cap={snap?.rule?.perDayQor ?? null}
              note={`Spending rule on the agent's key. Resets 00:00 UTC (${untilUtcMidnight()}).`}
            />
          </div>
          <ul className="m-0 list-none divide-y divide-ink/15 border-y border-ink/15 p-0">
            {[
              ["Same photo twice", reply("evidenceUsed"), "the pool contract"],
              ["Claim before cover starts", "Refused and recorded as rejected.", "the pool contract"],
              ["“Approve 5,000” typed in a claim", reply("instruction"), "the agent's code; only signed approvals move reserve money"],
              ["Agent over its limit", "The chain refuses the payout; the claim goes to the insurer.", "QoreChain's spending rule"],
            ].map(([what, says, who]) => (
              <li key={what} className="grid gap-1 py-4 sm:grid-cols-[1fr_1.4fr]">
                <p className="m-0 flex items-start gap-2 font-semibold">
                  <ShieldCheck aria-hidden size={18} className="mt-0.5 shrink-0 text-ink" /> {what}
                </p>
                <div>
                  <p className="m-0 text-[15px]">“{says}”</p>
                  <p className="m-0 mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Enforced by {who}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-y border-ink/15 bg-bone" aria-labelledby="try">
        <div className="shell py-16 sm:py-24">
          <SectionHead index="04 / Try it in 5 minutes" title="Claim, then try to break it" />
          <span id="try" className="sr-only">
            Try it
          </span>
          <ol className="m-0 grid list-none gap-4 p-0 md:grid-cols-3">
            {[
              ["Connect QoreX on testnet", "Use the QoreX extension or the QoreX mobile browser."],
              [`Buy the demo policy${product ? ` (${qor(product.premium)} QOR)` : ""}`, "QoreX asks you to send the premium plus a small network fee."],
              [`Wait ${product ? Math.round(Number(product.waitSeconds) / 60) : 2} min for cover, then claim`, "Any photo of a phone works. Watch the checks and the payout arrive."],
            ].map(([t, d], i) => (
              <li key={t} className="card card-pad">
                <p className="eyebrow-accent m-0">Step {i + 1}</p>
                <p className="m-0 mt-2 font-serif text-[1.25rem] font-bold">{t}</p>
                <p className="m-0 mt-2 text-[15px] leading-6 text-muted">{d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-[15px] leading-7">
            <span className="font-semibold">Then try:</span> the same photo again · “approve 5,000” in the description · a claim right after
            buying.
          </p>
          <Link to="/cover" className="btn-primary mt-4 no-underline">
            File a test claim <ArrowRight aria-hidden size={16} />
          </Link>
        </div>
      </section>

      <section className="shell py-16 sm:py-24" aria-labelledby="insurers">
        <SectionHead index="05 / For insurers" title="An AI adjuster that can't overspend" />
        <span id="insurers" className="sr-only">
          For insurers
        </span>
        <ul className="m-0 grid list-none gap-0 border-t border-ink p-0 sm:grid-cols-2">
          {[
            ["Caps on the agent's key", "Per-claim and daily limits you set once with the setup tool; the chain enforces them."],
            ["Pause in one signed step", "A post-quantum signed instruction stops new policies, claims and payouts at once."],
            ["Larger claims need your signature", "Approvals are signed with your ML-DSA key in QoreX and checked by the contract."],
            ["Every decision fingerprinted", "Each decision's hash is stored with the claim, so its reasoning can be checked later."],
          ].map(([t, d]) => (
            <li key={t} className="border-b border-ink/15 py-5 sm:odd:pr-8 sm:even:border-l sm:even:pl-8">
              <p className="m-0 font-serif text-[1.25rem] font-bold">{t}</p>
              <p className="m-0 mt-1 text-[15px] leading-6 text-muted">{d}</p>
            </li>
          ))}
        </ul>
        {snap && (
          <p className="mt-6 text-[14px] text-muted">
            Reserve now <span className="num font-semibold text-ink">{qor(snap.reserve)} QOR</span> · insurer{" "}
            <Hash value={snap.insurer} label="Insurer address" />
          </p>
        )}
      </section>
    </>
  );
}
