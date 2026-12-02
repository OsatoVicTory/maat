/**
 * Every error the app can meet, mapped to one plain-English sentence.
 * Contract errors arrive as viem errors carrying the custom error's name.
 */
import { QorexError } from "../qorex/signer";

export const CONTRACT_MESSAGES: Record<string, string> = {
  NotInsurer: "Only the insurer can do that.",
  NotAgent: "Only the claim agent can do that.",
  NotHolder: "Only the policy's holder can file a claim on it.",
  PolicyInactive: "This product isn't on sale.",
  WrongPremium: "Send exactly the premium.",
  EvidenceUsed: "This photo was already used for a claim.",
  InWaitingPeriod: "This claim was filed before your cover started.",
  OverMaxPayout: "This is over the policy's maximum payout.",
  PeriodLimit: "This policy allows one claim every 90 days.",
  ClaimClosed: "This claim has already been handled.",
  IsPaused: "Claims are paused by the insurer right now.",
  NonceUsed: "This approval was already used. Sign a new one.",
  Expired: "This approval has expired. Sign it again.",
  ExpiryTooFar: "This approval has expired. Sign it again.",
  InsurerKeyChanged: "The insurer's post-quantum key changed; re-pin it first.",
  TextTooLong: "That text is too long.",
  NoAmount: "Enter an amount above zero.",
  ReserveTooLow: "The pool's reserve is too low for this payout.",
  TransferFailed: "The transfer failed. Nothing was paid.",
  SameKey: "Your post-quantum key hasn't changed; nothing to re-pin.",
  BadSignature: "This isn't signed by the insurer's post-quantum key.",
  BadSignatureLength: "This isn't signed by the insurer's post-quantum key.",
  TextTooLarge: "This text can't be signed.",
  ReservedPrefix: "This text can't be signed.",
  KeyNotRegistered: "This account has no post-quantum key yet. Send one transaction from QoreX first.",
  PossessionNotProven: "This account's post-quantum key wasn't registered with proof of possession.",
  UnsupportedAlgorithm: "This account's post-quantum key isn't ML-DSA-87.",
  PrecompileInactive: "The post-quantum check isn't available on this network, so nothing was done.",
  PrecompileCallFailed: "The post-quantum check failed on the network, so nothing was done.",
};

const QOREX: Record<QorexError["kind"], string> = {
  missing: "Install QoreX to continue. It holds your post-quantum key.",
  outdated: "Update QoreX: this version can't do that yet.",
  declined: "You declined in QoreX. Nothing was sent.",
  refused: "QoreX wouldn't do this from a website.",
  failed: "QoreX couldn't finish. Try again.",
  badSignature: "QoreX didn't return a post-quantum signature. Update QoreX and try again.",
};

function errorName(err: unknown): string | undefined {
  let e = err as { data?: { errorName?: string }; cause?: unknown } | undefined;
  for (let i = 0; e && i < 8; i++) {
    if (e.data?.errorName) return e.data.errorName;
    e = e.cause as typeof e;
  }
  return undefined;
}

export function refusalMessage(err: unknown): string {
  if (err instanceof QorexError) return QOREX[err.kind];
  const name = errorName(err);
  if (name && CONTRACT_MESSAGES[name]) return CONTRACT_MESSAGES[name];
  const msg = (err as { shortMessage?: string; details?: string; message?: string })?.details ?? (err as Error)?.message ?? "";
  if (/window/i.test(msg)) return "QoreX needs to open a window for this transaction. Try again and approve it.";
  if (/user rejected|denied|4001/i.test(msg)) return QOREX.declined;
  if (/insufficient funds/i.test(msg)) return "This account doesn't have enough QOR.";
  if ((err as Error)?.name === "ApiError") return (err as Error).message;
  return "Something went wrong. Nothing was paid. Try again.";
}
