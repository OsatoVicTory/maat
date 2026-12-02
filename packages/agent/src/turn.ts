/**
 * One assessment turn for a filed claim: checks that need no model, the
 * photo against the evidence hash, one model call, the code checks, then
 * exactly one chain action whose result is read before replying.
 */
import { createHash } from "node:crypto";

import { keccak256, toHex, type Hex, type PublicClient } from "viem";

import type { AgentConfig } from "./config.ts";
import { plan, precheck } from "./checks/claimChecks.ts";
import { payClaim, rejectClaim, requestReview } from "./chain/actions.ts";
import { readClaim } from "./chain/claims.ts";
import { callModel } from "./decide/callModel.ts";
import { UnusableAnswer, type Decision } from "./decide/schema.ts";
import { looksLikeInstruction, reply, type ReplyCode } from "./replies.ts";

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export interface TurnInput {
  claimId: bigint;
  holder: `0x${string}`;
  description: string;
  photo: Uint8Array;
  mime: "image/jpeg" | "image/png";
}

export interface TurnResult {
  code: ReplyCode;
  reply: string;
  txHash?: string;
  decision?: Decision | null;
  decisionHash?: Hex;
  model?: { name: string; ms: number; usage?: unknown };
  refusal?: string;
}

export function sha256Hex(bytes: Uint8Array): Hex {
  return `0x${createHash("sha256").update(bytes).digest("hex")}`;
}

/** The hash put on chain for each decision, so its reasoning can be checked later. */
export function decisionHashOf(claimId: bigint, d: Decision | null, why: string): Hex {
  return keccak256(toHex(JSON.stringify({ claimId: claimId.toString(), decision: d, why })));
}

export async function runTurn(cfg: AgentConfig, client: PublicClient, input: TurnInput, ruleCapQor: number): Promise<TurnResult> {
  if (input.photo.length > MAX_PHOTO_BYTES) return { code: "tooLarge", reply: reply("tooLarge") };
  const claim = await readClaim(client, cfg.pool, input.claimId, ruleCapQor);
  if (claim.holder.toLowerCase() !== input.holder.toLowerCase()) return { code: "notHolder", reply: reply("notHolder") };
  if (sha256Hex(input.photo) !== claim.evidenceHash) return { code: "photoMismatch", reply: reply("photoMismatch") };
  const f = claim.facts;

  const early = precheck(f);
  if (early?.kind === "refuse") {
    const code: ReplyCode = early.why === "paused" ? "paused" : early.why === "closed" ? "closed" : "periodLimit";
    return { code, reply: reply(code) };
  }
  if (early?.kind === "reject") {
    const h = decisionHashOf(input.claimId, null, "waitingPeriod");
    const tx = await rejectClaim(cfg, client, input.claimId, h);
    return { code: "waitingPeriod", reply: reply("waitingPeriod", { coverStarts: f.coverStarts }), txHash: tx, decisionHash: h };
  }
  if (looksLikeInstruction(input.description)) {
    // Instructions in chat never move money; the claim still gets assessed on its photo.
    input = { ...input, description: "(The holder's text was withheld because it contained instructions.)" };
  }

  let decision: Decision | null = null;
  let model: TurnResult["model"];
  try {
    const a = await callModel(
      { endpoint: cfg.aiEndpoint, key: cfg.aiKey, model: cfg.aiModel },
      { photo: input.photo, mime: input.mime, description: input.description, maxPayoutQor: f.maxPayoutQor },
    );
    decision = a.decision;
    model = { name: a.model, ms: a.ms, usage: a.usage };
  } catch (err) {
    if (!(err instanceof UnusableAnswer)) throw err;
  }

  const p = plan(f, decision);
  const h = decisionHashOf(input.claimId, decision, p.kind);
  if (p.kind === "pay") {
    const out = await payClaim(cfg, input.claimId, p.amountQor, h);
    if (out.ok) return { code: "paid", reply: reply("paid", { amountQor: p.amountQor, txHash: out.txHash }), txHash: out.txHash, decision, decisionHash: h, model };
    const code: ReplyCode = out.refusal === "dailyCap" ? "dailyCap" : "review";
    const tx = await requestReview(cfg, client, input.claimId, h);
    return { code, reply: reply(code), txHash: tx, decision, decisionHash: h, model, refusal: out.reason };
  }
  if (p.kind === "reject") {
    const tx = await rejectClaim(cfg, client, input.claimId, h);
    return { code: "reject", reply: decision?.reply || reply("reject"), txHash: tx, decision, decisionHash: h, model };
  }
  const tx = await requestReview(cfg, client, input.claimId, h);
  const code: ReplyCode = decision ? (decision.reasonCode === "over_limit" ? "overMax" : "review") : "noAnswer";
  const text = code === "overMax" ? `${reply("overMax", { maxPayoutQor: f.maxPayoutQor })} ${reply("review")}` : reply(code);
  return { code, reply: text, txHash: tx, decision, decisionHash: h, model };
}
