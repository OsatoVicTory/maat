/**
 * What an authorised execution actually did. A refused execution is still a
 * code-0 transaction: success is read from the message response and the
 * `abstractaccount_execution_failed` event, never from the code alone.
 */
import { decodeAuthenticatorExecutions } from "@qorechain/sdk";

export type Outcome =
  | { ok: true; txHash: string; gasUsed: bigint }
  | { ok: false; txHash: string; refusal: Refusal; reason: string };

export type Refusal = "dailyCap" | "perClaimCap" | "notAllowedCall" | "linkExpired" | "contract" | "unknown";

export function classifyReason(reason: string): Refusal {
  const r = reason.toLowerCase();
  if (/daily|per day|day limit/.test(r)) return "dailyCap";
  if (/per[_ -]?tx|per execution|per-execution/.test(r)) return "perClaimCap";
  if (/allowed_evm_calls|not allowed|allowlist/.test(r)) return "notAllowedCall";
  if (/expir/.test(r)) return "linkExpired";
  if (/revert|execution reverted|vm error/.test(r)) return "contract";
  return "unknown";
}

export function readOutcome(tx: {
  hash: string;
  events: readonly { type: string; attributes: readonly { key: string; value: string }[] }[];
  msgResponses: readonly { typeUrl: string; value: Uint8Array }[];
}): Outcome {
  const results = decodeAuthenticatorExecutions({ events: tx.events, msgResponses: tx.msgResponses } as never);
  const first = results[0];
  if (!first) return { ok: false, txHash: tx.hash, refusal: "unknown", reason: "No execution result in the transaction" };
  if (first.success) return { ok: true, txHash: tx.hash, gasUsed: first.gasUsed };
  const reason = first.reason || first.vmError || "refused";
  return { ok: false, txHash: tx.hash, refusal: classifyReason(reason), reason };
}
