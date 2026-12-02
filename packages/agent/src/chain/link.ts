/**
 * Links the agent key to the insurer's account with a spending rule, in one
 * insurer-signed transaction: `[MsgUpdateSpendingRules, MsgRegisterAuthenticator]`.
 * The rule caps every payout per claim and per day in uqor, and allows only
 * one EVM call: `payClaim` on the pool.
 */
import { linkAuthenticatorMsgs, signAuthenticatorLinkEd25519 } from "@qorechain/sdk";
import { toFunctionSelector } from "viem";

/** The rule allows only this function on the pool. */
export const PAY_CLAIM_SELECTOR = toFunctionSelector("payClaim(uint256,bytes32)");

/** The chain's longest link: 30 days. */
export const MAX_LINK_SECONDS = 2_592_000;

export interface LinkPlan {
  chainId: string;
  insurer: string;
  pool: `0x${string}`;
  agentSeedHex: string;
  /** Per-claim cap in uqor. */
  perClaimUqor: bigint;
  /** Per-UTC-day cap in uqor. */
  perDayUqor: bigint;
  expiryUnix: number;
}

export function allowedPoolCall(pool: string): string {
  return `${pool.toLowerCase()}/${PAY_CLAIM_SELECTOR}`;
}

export function linkMessages(plan: LinkPlan) {
  if (plan.perClaimUqor <= 0n || plan.perDayUqor < plan.perClaimUqor) throw new Error("Caps must be positive, and the day's at least one claim's");
  const proof = signAuthenticatorLinkEd25519({ chainId: plan.chainId, account: plan.insurer, privateKey: plan.agentSeedHex });
  return linkAuthenticatorMsgs({
    owner: plan.insurer,
    chainId: plan.chainId,
    scheme: "ed25519",
    pubkey: proof.pubkey,
    permissions: ["evm"],
    expiryUnix: plan.expiryUnix,
    label: "maat-claim-agent",
    possessionProof: proof.possessionProof,
    spendingRule: {
      id: "maat-claims",
      enabled: true,
      perTxLimit: plan.perClaimUqor,
      dailyLimit: plan.perDayUqor,
      allowedDenoms: ["uqor"],
      allowedEvmCalls: [allowedPoolCall(plan.pool)],
    },
  });
}
