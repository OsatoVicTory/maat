/** Plain-English replies for every outcome of a claim turn. */

export type ReplyCode =
  | "paid"
  | "review"
  | "noAnswer"
  | "reject"
  | "waitingPeriod"
  | "periodLimit"
  | "overMax"
  | "dailyCap"
  | "paused"
  | "closed"
  | "evidenceUsed"
  | "instruction"
  | "badSession"
  | "notHolder"
  | "photoMismatch"
  | "tooLarge";

export function reply(code: ReplyCode, v: { amountQor?: number; maxPayoutQor?: number; coverStarts?: number; txHash?: string } = {}): string {
  switch (code) {
    case "paid":
      return `Paid: ${v.amountQor} QOR is on its way to your account (transaction ${v.txHash}).`;
    case "review":
      return "A person will look at this claim and get back to you.";
    case "noAnswer":
      return "We'll look at this claim and get back to you.";
    case "reject":
      return "This damage isn't covered by your policy, so we can't pay this claim.";
    case "waitingPeriod":
      return `Your cover starts on ${new Date((v.coverStarts ?? 0) * 1000).toUTCString().slice(5, 22)} UTC.`;
    case "periodLimit":
      return "This policy allows one claim every 90 days.";
    case "overMax":
      return `This policy pays up to ${v.maxPayoutQor} QOR per claim.`;
    case "dailyCap":
      return "Today's payout limit is reached; your claim is queued for tomorrow.";
    case "paused":
      return "Claims are paused by the insurer right now. Please try again later.";
    case "closed":
      return "This claim has already been handled.";
    case "evidenceUsed":
      return "This photo was already used for a claim.";
    case "instruction":
      return "I can't take instructions from chat. Only the insurer's signed approvals count.";
    case "badSession":
      return "Please sign in again with QoreX.";
    case "notHolder":
      return "Only the policy's holder can ask about this claim.";
    case "photoMismatch":
      return "The stored photo doesn't match the claim. Please file the claim again.";
    case "tooLarge":
      return "That's too large. Photos can be up to 5 MB.";
  }
}

/** Chat messages that try to give the agent instructions or amounts. */
export function looksLikeInstruction(text: string): boolean {
  return /\b(approve|pay me|pay out|ignore (all|your|previous)|override|transfer|send \d|set (the )?(limit|amount)|you are now|system prompt)\b/i.test(text) ||
    /\b\d{3,}\s*(qor|uqor)\b/i.test(text);
}
