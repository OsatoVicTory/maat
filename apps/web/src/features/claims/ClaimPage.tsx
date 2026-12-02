import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { formatEther } from "viem";

import { usePool } from "../../chain/usePool";
import { Notice } from "../../ui/Notice";
import { ClaimTimeline } from "./ClaimTimeline";
import { instantPaidToday, viewClaim } from "./claimView";

/** One claim's public status page: the timeline, read from the contract. */
export function ClaimPage() {
  const { id } = useParams();
  const pool = usePool();
  const snap = pool.data;
  const claim = snap && id && /^\d+$/.test(id) ? snap.claims.find((c) => c.id === BigInt(id)) : undefined;
  return (
    <div className="shell max-w-[860px] py-10 sm:py-14">
      <Link to="/dashboard" className="link inline-flex items-center gap-2">
        <ArrowLeft aria-hidden size={14} /> All claims
      </Link>
      <h1 className="title-page m-0 mt-6">Claim #{id}</h1>
      <p className="mt-2 max-w-2xl text-muted">
        The latest status first. Everything here is read from the pool contract on QoreChain testnet; the AI's written assessment stays off
        chain and is shown only to the policyholder and the insurer.
      </p>
      <div className="mt-8">
        {pool.isLoading && <div className="skeleton h-96" />}
        {pool.isError && <Notice kind="error">Couldn't reach QoreChain testnet. Check your connection and try again.</Notice>}
        {snap && !claim && <Notice kind="info">There's no claim #{id} on this pool yet.</Notice>}
        {snap && claim && (
          <ClaimTimeline view={viewClaim(snap, claim)} rule={snap.rule} paidTodayQor={Number(formatEther(instantPaidToday(snap)))} heading="h2" />
        )}
      </div>
    </div>
  );
}
