import { ImageIcon, Pause, Play } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { formatEther, parseEther } from "viem";
import { useAccount, usePublicClient } from "wagmi";

import { POOL_ADDRESS } from "../../chain/generated/contracts";
import { usePool } from "../../chain/usePool";
import { EVM_CHAIN_ID, approveText, pauseText } from "../../qorex/texts";
import { AddressFull } from "../../ui/AddressFull";
import { ConfirmSheet } from "../../ui/ConfirmSheet";
import { Hash } from "../../ui/Hash";
import { fmtQor } from "../../ui/LimitMeter";
import { Notice } from "../../ui/Notice";
import { StatusPill } from "../../ui/StatusPill";
import { refusalMessage } from "../../ui/refusals";
import { openReviews, utcDateTime, viewClaim } from "../claims/claimView";
import { api, useSession } from "../session/useSession";
import { SIGNATURE_LIFETIME_SECONDS, signApproval, signPause } from "./approvalText";

/** The signed text with its one-time number and expiry shown as the fields QoreX fills in. */
export function textPreview(text: string): string {
  const parts = text.split("|");
  return [...parts.slice(0, -2), "<one-time number>", "<expiry>"].join("|");
}

/** A positive amount in QOR, or null. */
export function parseAmount(v: string): bigint | null {
  if (!/^\d+(\.\d{1,18})?$/.test(v.trim())) return null;
  const wei = parseEther(v.trim());
  return wei > 0n ? wei : null;
}

export function InsurerConsole() {
  const publicClient = usePublicClient();
  const { address } = useAccount();
  const pool = usePool();
  const { getSession } = useSession();
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string; tx?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<{ kind: "approve"; claimId: bigint } | { kind: "pause"; paused: boolean } | null>(null);

  const snap = pool.data;
  const isInsurer = !!(address && snap && address.toLowerCase() === snap.insurer.toLowerCase());
  const waiting = snap ? openReviews(snap).map((c) => viewClaim(snap, c)) : null;

  async function run(what: () => Promise<{ text: string; tx?: string }>) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await what();
      setMsg({ kind: "success", ...r });
      setSheet(null);
      void pool.refetch();
    } catch (err) {
      setMsg({ kind: "error", text: refusalMessage(err) });
      setSheet(null);
    } finally {
      setBusy(false);
    }
  }

  const chainTime = async () => (await publicClient!.getBlock()).timestamp;

  async function showPhoto(claimId: bigint) {
    const session = await getSession();
    const res = await fetch("/api/photo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ session, claimId: claimId.toString() }) });
    if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "The photo isn't available.");
    const url = URL.createObjectURL(await res.blob());
    setPhotos((p) => ({ ...p, [claimId.toString()]: url }));
    return { text: "Photo loaded." };
  }

  const approving = sheet?.kind === "approve" ? waiting?.find((w) => w.claim.id === sheet.claimId) : undefined;
  const approveWei = approving ? parseAmount(amounts[approving.claim.id.toString()] ?? "") : null;

  return (
    <div className="shell py-10 sm:py-14">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow-accent m-0">[ Insurer console ]</p>
          <h1 className="title-page m-0 mt-2">Reviews and controls</h1>
        </div>
        {snap && (
          <button
            className={snap.paused ? "btn-primary" : "btn-danger"}
            disabled={busy || !isInsurer}
            onClick={() => setSheet({ kind: "pause", paused: !snap.paused })}
          >
            {snap.paused ? <Play aria-hidden size={15} /> : <Pause aria-hidden size={15} />}
            {snap.paused ? "Resume payouts" : "Pause payouts"}
          </button>
        )}
      </div>

      <div className="mt-6 space-y-3">
        {snap && !isInsurer && <Notice kind="info">Only the insurer's account can approve. You're viewing as a visitor.</Notice>}
        {snap?.paused && <Notice kind="review">The insurer has paused payouts. You can still look around.</Notice>}
        {pool.isError && <Notice kind="error">Couldn't reach QoreChain testnet. Check your connection and try again.</Notice>}
        {msg && (
          <Notice kind={msg.kind}>
            {msg.text}
            {msg.tx && (
              <span className="mt-1 block text-ink">
                Transaction <Hash value={msg.tx} label="Transaction" />
              </span>
            )}
          </Notice>
        )}
      </div>

      <section className="mt-10" aria-labelledby="queue">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="queue" className="title-section m-0">
            Claims waiting for you {waiting ? <span className="num text-muted">({waiting.length})</span> : null}
          </h2>
          <Link to="/dashboard" className="link">
            Dashboard →
          </Link>
        </div>
        <div className="ruler mt-3" aria-hidden />
        {pool.isLoading && <div className="skeleton mt-6 h-64" />}
        {waiting?.length === 0 && <p className="mt-6 text-muted">No claims are waiting for you.</p>}
        <div className="mt-6 space-y-6">
          {waiting?.map((w) => {
            const key = w.claim.id.toString();
            const wei = parseAmount(amounts[key] ?? "");
            const reserveAfter = snap && wei !== null ? snap.reserve - wei : null;
            return (
              <article key={key} className="card grid gap-0 border-l-4 border-l-review lg:grid-cols-[280px_1fr]">
                <div className="border-b border-ink/15 bg-paper p-5 lg:border-r lg:border-b-0">
                  {photos[key] ? (
                    <img src={photos[key]} alt={`Photo for claim ${key}`} className="max-h-72 w-full border border-ink/20 object-contain" />
                  ) : (
                    <div className="flex aspect-[4/3] flex-col items-center justify-center gap-3 border border-dashed border-rule text-center">
                      <ImageIcon aria-hidden size={28} className="text-muted" />
                      <button className="btn-secondary" disabled={busy || !isInsurer} onClick={() => void run(() => showPhoto(w.claim.id))}>
                        Show photo
                      </button>
                      <span className="px-3 text-[12px] text-muted">Signs a short text in QoreX; only the insurer can see photos.</span>
                    </div>
                  )}
                </div>
                <div className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="title-card m-0">
                      Claim #{key} · Policy #{w.claim.policyId.toString()}
                    </h3>
                    <StatusPill status="review" />
                  </div>
                  <p className="mt-1 mb-0 font-mono text-[12px] text-muted">Filed {utcDateTime(Number(w.claim.filedAt))}</p>
                  {w.policy && (
                    <p className="mt-4 mb-0 text-[14px]">
                      <span className="eyebrow block">Holder</span>
                      <AddressFull address={w.policy.holder} />
                    </p>
                  )}
                  <ul className="m-0 mt-4 list-none space-y-1 p-0 text-[14px]">
                    {w.checks.map((c) => (
                      <li key={c.label}>
                        {c.ok ? "✓" : c.ok === false ? "✕" : "–"} {c.label}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 mb-0 text-[14px]">
                    <span className="text-muted">Decision fingerprint </span>
                    <Hash value={w.claim.decisionHash} label="Decision fingerprint" />
                  </p>
                  <div className="mt-5 flex flex-wrap items-end gap-4">
                    <div>
                      <label className="field-label" htmlFor={`a${key}`}>
                        Pay amount (QOR)
                      </label>
                      <input
                        id={`a${key}`}
                        className="field w-40 num"
                        inputMode="decimal"
                        value={amounts[key] ?? ""}
                        onChange={(e) => setAmounts({ ...amounts, [key]: e.target.value })}
                      />
                    </div>
                    <p className="m-0 pb-3 text-[14px] text-muted num">
                      Reserve {snap ? qorText(snap.reserve) : "…"} QOR
                      {reserveAfter !== null && (reserveAfter >= 0n ? ` · after paying ${qorText(reserveAfter)} QOR` : "")}
                    </p>
                  </div>
                  {snap && wei !== null && wei > snap.reserve && (
                    <div className="mt-3">
                      <Notice kind="refused">
                        The reserve has {qorText(snap.reserve)} QOR; this payout needs {qorText(wei)} QOR. Deposit first.
                      </Notice>
                    </div>
                  )}
                  <button
                    className="btn-primary mt-5"
                    disabled={busy || !isInsurer || wei === null || (snap ? wei > snap.reserve : true)}
                    onClick={() => setSheet({ kind: "approve", claimId: w.claim.id })}
                  >
                    Approve and pay…
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <p className="mt-10 text-[14px] text-muted">To top up the reserve, send QOR to the pool's address: <AddressFull address={POOL_ADDRESS} /></p>

      {approving && approveWei !== null && approving.policy && (
        <ConfirmSheet
          open
          onOpenChange={(o) => !o && setSheet(null)}
          title={`Approve claim #${approving.claim.id}`}
          action="Sign approval in QoreX"
          busy={busy}
          signedText={textPreview(
            approveText({ chainId: EVM_CHAIN_ID, pool: POOL_ADDRESS, claimId: approving.claim.id, amount: approveWei, holder: approving.policy.holder, nonce: 0n, expiry: 0n }),
          )}
          onConfirm={() =>
            void run(async () => {
              const signed = await signApproval(POOL_ADDRESS, approving.claim.id, approveWei, approving.policy!.holder, await chainTime());
              const r = await api<{ txHash: string }>("approve", signed);
              return { text: "Approved and paid from the reserve.", tx: r.txHash };
            })
          }
        >
          <p className="m-0">
            Pay <strong className="num">{qorText(approveWei)} QOR</strong> from the reserve to
          </p>
          <AddressFull address={approving.policy.holder} />
          <p className="m-0">
            Valid for {Number(SIGNATURE_LIFETIME_SECONDS) / 60} minutes after you sign. This payout can't be undone.
          </p>
          <details className="text-[14px]">
            <summary className="cursor-pointer font-semibold">What each part means</summary>
            <p className="m-0 mt-2 text-muted">
              maat-v1 · approve · chain {EVM_CHAIN_ID.toString()} · this pool · claim number · amount in the smallest unit (wei) · holder · a one-time
              number · the expiry time. The contract checks your ML-DSA signature over exactly this text.
            </p>
          </details>
        </ConfirmSheet>
      )}

      {sheet?.kind === "pause" && (
        <ConfirmSheet
          open
          onOpenChange={(o) => !o && setSheet(null)}
          title={sheet.paused ? "Pause payouts" : "Resume payouts"}
          action={sheet.paused ? "Sign pause in QoreX" : "Sign resume in QoreX"}
          danger={sheet.paused}
          busy={busy}
          signedText={textPreview(pauseText({ chainId: EVM_CHAIN_ID, pool: POOL_ADDRESS, paused: sheet.paused, nonce: 0n, expiry: 0n }))}
          onConfirm={() =>
            void run(async () => {
              const r = await api<{ txHash: string }>("instruct", await signPause(POOL_ADDRESS, sheet.paused, await chainTime()));
              return { text: sheet.paused ? "Paused." : "Resumed.", tx: r.txHash };
            })
          }
        >
          <p className="m-0">
            {sheet.paused
              ? "A signed pause stops new policies, claims and payouts at once; resume the same way."
              : "Resuming lets policies, claims and payouts go ahead again."}
          </p>
        </ConfirmSheet>
      )}
    </div>
  );
}

function qorText(wei: bigint): string {
  return fmtQor(Number(formatEther(wei)));
}
