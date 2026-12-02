import { useEffect, useState } from "react";
import { parseEther, parseEventLogs } from "viem";
import { usePublicClient } from "wagmi";

import { POOL_ADDRESS, POOL_DEPLOY_BLOCK, poolAbi } from "../../chain/generated/contracts";
import { AddressFull } from "../../ui/AddressFull";
import { Notice } from "../../ui/Notice";
import { refusalMessage } from "../../ui/refusals";
import { api, useSession } from "../session/useSession";
import { signApproval, signPause } from "./approvalText";

interface Waiting {
  claimId: bigint;
  holder: `0x${string}`;
  decisionHash: `0x${string}`;
}

export function InsurerConsole() {
  const publicClient = usePublicClient();
  const { getSession } = useSession();
  const [waiting, setWaiting] = useState<Waiting[] | null>(null);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!publicClient) return;
    (async () => {
      const logs = await publicClient.getLogs({ address: POOL_ADDRESS, fromBlock: POOL_DEPLOY_BLOCK, toBlock: "latest" });
      const reviews = parseEventLogs({ abi: poolAbi, logs, eventName: "ReviewRequested" });
      const rows: Waiting[] = [];
      for (const r of reviews) {
        const c = (await publicClient.readContract({ address: POOL_ADDRESS, abi: poolAbi, functionName: "getClaim", args: [r.args.claimId] })) as { status: number; policyId: bigint };
        if (c.status !== 3) continue;
        const pol = (await publicClient.readContract({ address: POOL_ADDRESS, abi: poolAbi, functionName: "getPolicy", args: [c.policyId] })) as { holder: `0x${string}` };
        rows.push({ claimId: r.args.claimId, holder: pol.holder, decisionHash: r.args.decisionHash });
      }
      setWaiting(rows);
    })().catch(() => setWaiting([]));
  }, [publicClient, tick]);

  async function run(what: () => Promise<string>) {
    setBusy(true);
    setMsg(null);
    try {
      setMsg({ kind: "success", text: await what() });
      setTick((t) => t + 1);
    } catch (err) {
      setMsg({ kind: "error", text: refusalMessage(err) });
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
    return "Photo loaded.";
  }

  return (
    <section>
      <h1>Insurer console</h1>
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      <div className="card">
        <h2>Claims waiting for you</h2>
        {waiting === null && <p className="muted">Loading…</p>}
        {waiting?.length === 0 && <p className="muted">Nothing waiting.</p>}
        {waiting?.map((w) => (
          <article key={w.claimId.toString()} className="card">
            <strong>Claim {w.claimId.toString()}</strong>
            <p>
              Holder <AddressFull address={w.holder} />
            </p>
            <p className="muted">Decision record {w.decisionHash.slice(0, 18)}…</p>
            {photos[w.claimId.toString()] ? (
              <img src={photos[w.claimId.toString()]} alt={`Claim ${w.claimId} photo`} style={{ maxWidth: "100%", maxHeight: 320 }} />
            ) : (
              <button className="secondary" disabled={busy} onClick={() => void run(() => showPhoto(w.claimId))}>
                Show photo
              </button>
            )}
            <label htmlFor={`a${w.claimId}`}>Approve amount (QOR)</label>
            <input id={`a${w.claimId}`} inputMode="decimal" value={amounts[w.claimId.toString()] ?? ""} onChange={(e) => setAmounts({ ...amounts, [w.claimId.toString()]: e.target.value })} />
            <p>
              <button
                disabled={busy || !amounts[w.claimId.toString()]}
                onClick={() =>
                  void run(async () => {
                    const signed = await signApproval(POOL_ADDRESS, w.claimId, parseEther(amounts[w.claimId.toString()]), w.holder, await chainTime());
                    const r = await api<{ txHash: string }>("approve", signed);
                    return `Approved and paid from the reserve (transaction ${r.txHash}).`;
                  })
                }
              >
                Sign approval in QoreX
              </button>
            </p>
          </article>
        ))}
      </div>
      <div className="card">
        <h2>Pause</h2>
        <p className="muted">A signed pause stops new policies, claims and payouts at once; resume the same way.</p>
        <div className="row">
          {[true, false].map((paused) => (
            <button
              key={String(paused)}
              className={paused ? "" : "secondary"}
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const r = await api<{ txHash: string }>("instruct", await signPause(POOL_ADDRESS, paused, await chainTime()));
                  return `${paused ? "Paused" : "Resumed"} (transaction ${r.txHash}).`;
                })
              }
            >
              {paused ? "Pause claims" : "Resume"}
            </button>
          ))}
        </div>
      </div>
      <p className="muted">Reserve and limits are on the dashboard. To top up the reserve, send QOR to the pool's address.</p>
    </section>
  );
}
