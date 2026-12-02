/**
 * Read-only view of the policy pool for the public pages: products, claims,
 * contract events with their block times, the reserve, the pause flag and the
 * agent's spending rule. Nothing here signs or sends.
 */
import { toQorAddress } from "@qorechain/evm";
import { parseEventLogs, type Log, type PublicClient } from "viem";

import { POOL_ADDRESS, POOL_DEPLOY_BLOCK, poolAbi } from "./generated/contracts";
import { restGet } from "./rest";

/** The testnet RPC answers eth_getLogs for at most this many blocks at once. */
export const LOG_RANGE = 10_000n;

export const ClaimStatus = { None: 0, Open: 1, Paid: 2, Review: 3, Rejected: 4 } as const;
export const ZERO_HASH = `0x${"0".repeat(64)}` as const;

export interface Product {
  id: bigint;
  premium: bigint;
  maxPayout: bigint;
  waitSeconds: bigint;
  claimsPerPeriod: number;
  periodSeconds: bigint;
  active: boolean;
}

export interface Policy {
  id: bigint;
  holder: `0x${string}`;
  productId: bigint;
  start: bigint;
}

export interface ClaimRecord {
  id: bigint;
  policyId: bigint;
  evidenceHash: `0x${string}`;
  filedAt: bigint;
  status: number;
  paid: bigint;
  decisionHash: `0x${string}`;
}

export type PoolEventName = "ClaimFiled" | "ClaimPaid" | "ClaimRejected" | "ReviewRequested" | "Paused" | "PolicyBought" | "ProductCreated" | "InsurerKeyRepinned";

export interface PoolEvent {
  name: PoolEventName;
  args: Record<string, unknown>;
  claimId?: bigint;
  blockNumber: bigint;
  logIndex: number;
  time: number;
  tx: `0x${string}`;
}

export interface SpendingRule {
  perClaimQor: number;
  perDayQor: number;
}

export interface PoolSnapshot {
  insurer: `0x${string}`;
  paused: boolean;
  reserve: bigint;
  products: Product[];
  policies: Map<bigint, Policy>;
  claims: ClaimRecord[];
  events: PoolEvent[];
  rule: SpendingRule | null;
  readAt: number;
}

/** Splits [from, to] into ranges the RPC accepts. */
export function logRanges(from: bigint, to: bigint, size = LOG_RANGE): [bigint, bigint][] {
  const out: [bigint, bigint][] = [];
  for (let f = from; f <= to; f += size) out.push([f, f + size - 1n > to ? to : f + size - 1n]);
  return out;
}

async function poolLogs(client: PublicClient, latest: bigint): Promise<Log[]> {
  const ranges = logRanges(POOL_DEPLOY_BLOCK, latest);
  const out: Log[] = [];
  for (let i = 0; i < ranges.length; i += 4) {
    const batch = await Promise.all(
      ranges.slice(i, i + 4).map(([fromBlock, toBlock]) => client.getLogs({ address: POOL_ADDRESS, fromBlock, toBlock })),
    );
    for (const logs of batch) out.push(...logs);
  }
  return out;
}

const read = <T>(client: PublicClient, functionName: string, args: readonly unknown[] = []) =>
  client.readContract({ address: POOL_ADDRESS, abi: poolAbi, functionName, args } as never) as Promise<T>;

/** The agent's spending rule on the insurer's account, read from the chain's REST API. */
export async function readRule(insurer: `0x${string}`): Promise<SpendingRule | null> {
  const body = await restGet<{ rules?: { enabled?: boolean; per_tx_limit?: string; daily_limit?: string }[] }>(
    `/qorechain/abstractaccount/v1/accounts/${toQorAddress(insurer)}/spending_rules`,
  );
  const rule = body.rules?.find((r) => r.enabled);
  if (!rule?.per_tx_limit || !rule.daily_limit) return null;
  return { perClaimQor: Number(rule.per_tx_limit) / 1e6, perDayQor: Number(rule.daily_limit) / 1e6 };
}

export async function readPool(client: PublicClient): Promise<PoolSnapshot> {
  const latest = await client.getBlockNumber();
  const [insurer, paused, reserve, productCount, claimCount, logs] = await Promise.all([
    read<`0x${string}`>(client, "insurer"),
    read<boolean>(client, "paused"),
    client.getBalance({ address: POOL_ADDRESS }),
    read<bigint>(client, "productCount"),
    read<bigint>(client, "claimCount"),
    poolLogs(client, latest),
  ]);

  const products: Product[] = [];
  for (let id = 1n; id <= productCount; id++) products.push({ id, ...(await read<Omit<Product, "id">>(client, "getProduct", [id])) });

  const claims: ClaimRecord[] = await Promise.all(
    Array.from({ length: Number(claimCount) }, async (_, i) => {
      const id = BigInt(i + 1);
      return { id, ...(await read<Omit<ClaimRecord, "id">>(client, "getClaim", [id])) };
    }),
  );

  const policies = new Map<bigint, Policy>();
  await Promise.all(
    [...new Set(claims.map((c) => c.policyId))].map(async (id) => {
      policies.set(id, { id, ...(await read<Omit<Policy, "id">>(client, "getPolicy", [id])) });
    }),
  );

  const parsed = parseEventLogs({ abi: poolAbi, logs });
  const times = new Map<bigint, number>();
  await Promise.all(
    [...new Set(parsed.map((e) => e.blockNumber))].map(async (n) => {
      times.set(n, Number((await client.getBlock({ blockNumber: n })).timestamp));
    }),
  );
  const events: PoolEvent[] = parsed
    .map((e) => {
      const args = e.args as Record<string, unknown>;
      return {
        name: e.eventName as PoolEventName,
        args,
        claimId: typeof args.claimId === "bigint" ? args.claimId : undefined,
        blockNumber: e.blockNumber,
        logIndex: e.logIndex,
        time: times.get(e.blockNumber) ?? 0,
        tx: e.transactionHash,
      };
    })
    .sort((a, b) => (a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber < b.blockNumber ? -1 : 1));

  const rule = await readRule(insurer).catch(() => null);
  return { insurer, paused, reserve, products, policies, claims, events, rule, readAt: Date.now() };
}
