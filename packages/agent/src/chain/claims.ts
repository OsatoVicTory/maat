/** Reads the pool state a decision needs. */
import { createPublicClient, defineChain, formatEther, http, type PublicClient } from "viem";

import type { Network } from "../config.ts";
import type { ClaimFacts } from "../checks/claimChecks.ts";
import { poolAbi } from "./poolAbi.ts";

const STATUS = ["none", "open", "paid", "review", "rejected"] as const;

export function evmClient(network: Network): PublicClient {
  const chain = defineChain({
    id: network.evmChainId,
    name: "QoreChain",
    nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
    rpcUrls: { default: { http: [network.evmRpc] } },
  });
  return createPublicClient({ chain, transport: http(network.evmRpc) }) as PublicClient;
}

export interface ClaimView {
  claimId: bigint;
  policyId: bigint;
  holder: `0x${string}`;
  evidenceHash: `0x${string}`;
  facts: ClaimFacts;
}

export async function readClaim(client: PublicClient, pool: `0x${string}`, claimId: bigint, ruleCapQor: number): Promise<ClaimView> {
  const read = <T>(functionName: string, args: readonly unknown[] = []) =>
    client.readContract({ address: pool, abi: poolAbi, functionName, args } as never) as Promise<T>;
  const c = await read<{ policyId: bigint; evidenceHash: `0x${string}`; filedAt: bigint; status: number }>("getClaim", [claimId]);
  if (c.status === 0) throw new Error("No such claim");
  const pol = await read<{ holder: `0x${string}`; productId: bigint; start: bigint }>("getPolicy", [c.policyId]);
  const prod = await read<{ maxPayout: bigint; waitSeconds: bigint; claimsPerPeriod: number; periodSeconds: bigint }>("getProduct", [pol.productId]);
  const block = await client.getBlock();
  const period = (block.timestamp - pol.start) / BigInt(prod.periodSeconds);
  const [paused, claimsInPeriod] = await Promise.all([read<boolean>("paused"), read<bigint>("claimsIn", [c.policyId, period])]);
  return {
    claimId,
    policyId: c.policyId,
    holder: pol.holder,
    evidenceHash: c.evidenceHash,
    facts: {
      paused,
      status: STATUS[c.status] as ClaimFacts["status"],
      filedAt: Number(c.filedAt),
      coverStarts: Number(pol.start + BigInt(prod.waitSeconds)),
      claimsInPeriod: Number(claimsInPeriod),
      claimsPerPeriod: Number(prod.claimsPerPeriod),
      maxPayoutQor: Number(formatEther(prod.maxPayout)),
      ruleCapQor,
    },
  };
}
