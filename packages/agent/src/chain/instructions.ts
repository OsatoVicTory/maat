/**
 * Relays the insurer's signed instructions: an approved payout from the
 * reserve, or pause and resume. The pool checks the insurer's ML-DSA-87
 * signature itself; the agent only carries it.
 */
import type { Hex, PublicClient } from "viem";

import type { AgentConfig } from "../config.ts";
import { agentCall } from "./actions.ts";

export interface SignedApproval {
  claimId: bigint;
  amountWei: bigint;
  nonce: bigint;
  expiry: bigint;
  signature: Hex;
}

export interface SignedPause {
  paused: boolean;
  nonce: bigint;
  expiry: bigint;
  signature: Hex;
}

const ML_DSA_87_SIGNATURE_HEX = 2 + 4627 * 2;

function checkSignature(sig: string): void {
  if (!/^0x[0-9a-fA-F]+$/.test(sig) || sig.length !== ML_DSA_87_SIGNATURE_HEX) throw new Error("Not a post-quantum signature");
}

export function relayApproval(cfg: AgentConfig, client: PublicClient, a: SignedApproval): Promise<Hex> {
  checkSignature(a.signature);
  return agentCall(cfg, client, "payApproved", [a.claimId, a.amountWei, a.nonce, a.expiry, a.signature]);
}

export function relayPause(cfg: AgentConfig, client: PublicClient, p: SignedPause): Promise<Hex> {
  checkSignature(p.signature);
  return agentCall(cfg, client, "setPaused", [p.paused, p.nonce, p.expiry, p.signature]);
}
