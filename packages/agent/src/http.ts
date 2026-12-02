/** Small helpers shared by the API routes: size-limited JSON bodies and plain-English errors. */

export const MAX_BODY_BYTES = 64 * 1024;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Reads a JSON body, refusing it before parsing when it is larger than `limit`. */
export async function readJson<T>(request: Request, limit = MAX_BODY_BYTES): Promise<T> {
  if (request.method !== "POST") throw new HttpError(405, "Use POST.");
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > limit) throw new HttpError(413, "That's too large.");
  const text = await request.text();
  if (text.length > limit) throw new HttpError(413, "That's too large.");
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new HttpError(400, "The request isn't valid JSON.");
  }
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body, (_, v) => (typeof v === "bigint" ? v.toString() : v)), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

const CONTRACT_REFUSALS: Record<string, string> = {
  ClaimClosed: "This claim has already been handled.",
  NonceUsed: "This approval was already used. Sign a new one.",
  Expired: "This approval has expired. Sign it again.",
  ExpiryTooFar: "This approval has expired. Sign it again.",
  BadSignature: "This isn't signed by the insurer's post-quantum key.",
  BadSignatureLength: "This isn't signed by the insurer's post-quantum key.",
  InsurerKeyChanged: "The insurer's post-quantum key changed; the insurer must re-pin it first.",
  IsPaused: "Claims are paused by the insurer right now.",
  ReserveTooLow: "The pool's reserve is too low for this payout.",
  InWaitingPeriod: "This claim was filed before the cover started.",
  PeriodLimit: "This policy allows one claim every 90 days.",
  NotAgent: "Only the agent account can do that.",
  PrecompileInactive: "The post-quantum check isn't available on this network, so nothing was done.",
  PrecompileCallFailed: "The post-quantum check failed on the network, so nothing was done.",
};

function contractErrorName(err: unknown): string | undefined {
  let e = err as { data?: { errorName?: string }; cause?: unknown } | undefined;
  for (let i = 0; e && i < 8; i++) {
    if (e.data?.errorName) return e.data.errorName;
    e = e.cause as typeof e;
  }
  return undefined;
}

/** Runs a route; known errors become their message, anything else a generic one (details only in the log). */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    if ((err as Error)?.name === "BadSession") return json({ error: "Please sign in again with QoreX." }, 401);
    const name = contractErrorName(err);
    if (name) return json({ error: CONTRACT_REFUSALS[name] ?? "The pool refused this.", refusal: name }, 409);
    console.error("route error:", String((err as Error)?.message ?? err).split("\n")[0]);
    return json({ error: "Something went wrong on our side. Nothing was paid. Try again." }, 500);
  }
}

export function bigintField(v: unknown, name: string): bigint {
  if (typeof v !== "string" || !/^\d{1,78}$/.test(v)) throw new HttpError(400, `${name} must be a whole number.`);
  return BigInt(v);
}
