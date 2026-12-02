import { useEffect, useState } from "react";
import { formatEther, parseEventLogs } from "viem";
import { usePublicClient } from "wagmi";

import { POOL_ADDRESS, POOL_DEPLOY_BLOCK, poolAbi } from "../../chain/generated/contracts";
import { Notice } from "../../ui/Notice";

interface Status {
  paused: boolean;
  reserveQor: string;
  perClaimQor: number | null;
  perDayQor: number | null;
  linkExpiryUnix: string | null;
  window: { found: boolean; live?: boolean; remainingBlocks?: string; remainingTxs?: string };
}

interface Counts {
  paidToday: bigint;
  instant: number;
  approved: number;
  reviews: number;
  rejected: number;
}

export function Dashboard() {
  const publicClient = usePublicClient();
  const [status, setStatus] = useState<Status | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/status")
      .then(async (r) => (r.ok ? setStatus((await r.json()) as Status) : setError("The agent's status isn't available.")))
      .catch(() => setError("The agent's status isn't available."));
    if (!publicClient) return;
    (async () => {
      const logs = await publicClient.getLogs({ address: POOL_ADDRESS, fromBlock: POOL_DEPLOY_BLOCK, toBlock: "latest" });
      const paid = parseEventLogs({ abi: poolAbi, logs, eventName: "ClaimPaid" });
      const dayStart = BigInt(Math.floor(Date.now() / 86_400_000) * 86_400);
      let paidToday = 0n;
      for (const p of paid) {
        if (p.args.approved) continue;
        const block = await publicClient.getBlock({ blockNumber: p.blockNumber });
        if (block.timestamp >= dayStart) paidToday += p.args.amount;
      }
      setCounts({
        paidToday,
        instant: paid.filter((p) => !p.args.approved).length,
        approved: paid.filter((p) => p.args.approved).length,
        reviews: parseEventLogs({ abi: poolAbi, logs, eventName: "ReviewRequested" }).length,
        rejected: parseEventLogs({ abi: poolAbi, logs, eventName: "ClaimRejected" }).length,
      });
    })().catch(() => setCounts(null));
  }, [publicClient]);

  return (
    <section>
      <h1>Dashboard</h1>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="card">
        <table>
          <tbody>
            <tr><td>Claims</td><td>{status ? (status.paused ? "Paused" : "Open") : "…"}</td></tr>
            <tr><td>Instant payouts today (UTC)</td><td>{counts ? `${formatEther(counts.paidToday)} QOR` : "…"} {status?.perDayQor != null && `of ${status.perDayQor} QOR (the chain's daily cap)`}</td></tr>
            <tr><td>Per-claim cap (chain)</td><td>{status?.perClaimQor != null ? `${status.perClaimQor} QOR` : "…"}</td></tr>
            <tr><td>Reserve</td><td>{status ? `${status.reserveQor} QOR` : "…"}</td></tr>
            <tr><td>Paid instantly / approved by the insurer</td><td>{counts ? `${counts.instant} / ${counts.approved}` : "…"}</td></tr>
            <tr><td>Sent to a person / rejected</td><td>{counts ? `${counts.reviews} / ${counts.rejected}` : "…"}</td></tr>
            <tr><td>Agent key link expires</td><td>{status?.linkExpiryUnix ? new Date(Number(status.linkExpiryUnix) * 1000).toUTCString() : "not linked"}</td></tr>
            <tr><td>Agent window</td><td>{status ? (status.window.found && status.window.live ? `${status.window.remainingTxs} transactions, ${status.window.remainingBlocks} blocks left` : "closed (renewed on the next action)") : "…"}</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
