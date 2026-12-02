/**
 * The model's decision, in a fixed format. Code parses and validates every
 * answer, even when the endpoint promises JSON; anything else is "no usable
 * answer" and the claim goes to a person.
 */

export const ACTIONS = ["pay", "review", "reject"] as const;
export const REASON_CODES = ["covered", "not_covered", "unclear_photo", "over_limit", "suspicious"] as const;
export const MAX_ANSWER_BYTES = 16 * 1024;
export const MAX_EXPLANATION_CHARS = 1000;
export const MAX_REPLY_CHARS = 600;

export interface Decision {
  action: (typeof ACTIONS)[number];
  amountQor: number;
  reasonCode: (typeof REASON_CODES)[number];
  explanation: string;
  reply: string;
}

export class UnusableAnswer extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "UnusableAnswer";
  }
}

/** Strips an optional ```json fence some models add around the object. */
function unfence(text: string): string {
  const m = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/.exec(text);
  return m ? m[1] : text;
}

export function parseDecision(raw: string, maxPayoutQor: number): Decision {
  if (new TextEncoder().encode(raw).length > MAX_ANSWER_BYTES) throw new UnusableAnswer("answer too large");
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(unfence(raw)) as Record<string, unknown>;
  } catch {
    throw new UnusableAnswer("not JSON");
  }
  if (typeof v !== "object" || v === null) throw new UnusableAnswer("not an object");
  const { action, amountQor, reasonCode, explanation, reply } = v;
  if (!ACTIONS.includes(action as Decision["action"])) throw new UnusableAnswer("bad action");
  if (!REASON_CODES.includes(reasonCode as Decision["reasonCode"])) throw new UnusableAnswer("bad reason code");
  if (typeof amountQor !== "number" || !Number.isFinite(amountQor) || amountQor < 0) throw new UnusableAnswer("bad amount");
  if (typeof explanation !== "string" || explanation.length === 0 || explanation.length > MAX_EXPLANATION_CHARS) {
    throw new UnusableAnswer("bad explanation");
  }
  if (typeof reply !== "string" || reply.length > MAX_REPLY_CHARS) throw new UnusableAnswer("bad reply");
  if (action === "pay" && (amountQor <= 0 || amountQor > maxPayoutQor)) {
    // Code never pays more than the product allows; a larger ask is a person's call.
    return { action: "review", amountQor, reasonCode: "over_limit", explanation, reply };
  }
  return { action: action as Decision["action"], amountQor, reasonCode: reasonCode as Decision["reasonCode"], explanation, reply };
}
