/**
 * The agent account's own EVM window, scoped to the pool only: it lets the
 * agent account call `requestReview`, `rejectClaim`, `payApproved` and
 * `setPaused`, and nothing else. Renewed when nearly used up.
 */
import { fetchEvmWindow, openEvmWindowMsg, type UnifiedAccount } from "@qorechain/sdk";

import type { Network } from "../config.ts";
import { relay } from "./hybridRelay.ts";

/** The chain's longest window (about 24 hours on testnet). */
export const WINDOW_BLOCKS = 17_280n;
export const WINDOW_TXS = 200n;
/** Fees only: value plus maximum fee per admitted transaction, in uqor. */
export const WINDOW_MAX_UQOR = 3_000_000n;

export function windowMessage(sender: string, pool: string) {
  return openEvmWindowMsg({ sender, blocks: WINDOW_BLOCKS, maxTxs: WINDOW_TXS, maxValue: WINDOW_MAX_UQOR, allowedTargets: [pool] });
}

/** Opens a fresh window unless the current one still has room for a few transactions. */
export async function ensureWindow(network: Network, agent: UnifiedAccount, pool: string): Promise<string | null> {
  const w = (await fetchEvmWindow({ rest: network.rest, address: agent.cosmos })) as {
    found: boolean;
    live?: boolean;
    remainingBlocks?: bigint | number;
    remainingTxs?: bigint | number;
    remainingValue?: bigint | number | string;
  };
  const enough =
    w.found && w.live && BigInt(w.remainingBlocks ?? 0) > 100n && BigInt(w.remainingTxs ?? 0) > 2n && BigInt(w.remainingValue ?? 0) > 300_000n;
  if (enough) return null;
  const tx = await relay(network, agent, [windowMessage(agent.cosmos, pool)]);
  return tx.hash;
}
