/**
 * The QoreX native lane: connect, sign a text with the account's post-quantum
 * key, and send QoreChain transactions. Every failure becomes a QorexError
 * whose `kind` the UI maps to a plain-English message.
 */
const MAX_TEXT_BYTES = 4096;

/** Throws unless QoreX will sign `text` and the pool will accept it. */
function assertSignable(text: string): void {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes === 0 || bytes > MAX_TEXT_BYTES) throw new Error(`A signed text must be 1 to ${MAX_TEXT_BYTES} bytes`);
  if (text.startsWith("qorechain-")) throw new Error("A signed text can't start with the QoreChain signing prefix");
}

export const COSMOS_CHAIN_ID = "qorechain-diana";
export const ML_DSA_87_SIGNATURE_BYTES = 4627;

export type QorexErrorKind = "missing" | "outdated" | "declined" | "refused" | "failed" | "badSignature";

export class QorexError extends Error {
  constructor(
    readonly kind: QorexErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "QorexError";
  }
}

export interface NativeMessage {
  typeUrl: string;
  value: Uint8Array;
}

interface NativeProvider {
  capabilities?: string[];
  enable(chainId: string): Promise<void>;
  getKey(chainId: string): Promise<{ bech32Address: string }>;
  signArbitrary(chainId: string, signer: string, data: string): Promise<unknown>;
  signAndBroadcast(req: {
    chainId: string;
    messages: NativeMessage[];
    memo?: string;
    gasLimit?: number;
  }): Promise<{ txHash: string; code: number; height?: number; shield?: string }>;
}

declare global {
  interface Window {
    qorex?: { native?: NativeProvider };
  }
}

export function nativeProvider(): NativeProvider {
  const native = typeof window === "undefined" ? undefined : window.qorex?.native;
  if (!native) throw new QorexError("missing", "QoreX is not installed in this browser.");
  return native;
}

function can(native: NativeProvider, name: "signArbitrary" | "signAndBroadcast"): boolean {
  return native.capabilities?.includes(name) === true || typeof native[name] === "function";
}

function wrap(err: unknown): QorexError {
  if (err instanceof QorexError) return err;
  const e = err as { code?: number; message?: string };
  if (e?.code === 4001 || /rejected/i.test(e?.message ?? "")) return new QorexError("declined", "You declined in QoreX.");
  if (/cannot show what|will not sign|refused/i.test(e?.message ?? "")) return new QorexError("refused", e.message ?? "");
  return new QorexError("failed", e?.message ?? String(err));
}

/** Connects the native lane and returns the account's qor1 address. */
export async function connectNative(): Promise<string> {
  const native = nativeProvider();
  try {
    await native.enable(COSMOS_CHAIN_ID);
    return (await native.getKey(COSMOS_CHAIN_ID)).bech32Address;
  } catch (err) {
    throw wrap(err);
  }
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Reads the ML-DSA-87 signature out of what `signArbitrary` returned. */
export function pqSignatureOf(result: unknown): Uint8Array {
  const pq = (result as { pq?: { algorithmId?: unknown; signature?: unknown } } | null)?.pq;
  if (!pq || typeof pq.signature !== "string") {
    throw new QorexError("badSignature", "QoreX returned no post-quantum signature.");
  }
  const sig = base64ToBytes(pq.signature);
  if (sig.length !== ML_DSA_87_SIGNATURE_BYTES) {
    throw new QorexError("badSignature", `The post-quantum signature has ${sig.length} bytes, not ${ML_DSA_87_SIGNATURE_BYTES}.`);
  }
  return sig;
}

/** Has QoreX sign `text` with the account's keys; returns the ML-DSA-87 signature as 0x hex. */
export async function signText(signer: string, text: string): Promise<`0x${string}`> {
  assertSignable(text);
  const native = nativeProvider();
  if (!can(native, "signArbitrary")) throw new QorexError("outdated", "This QoreX can't sign messages. Update QoreX.");
  let result: unknown;
  try {
    result = await native.signArbitrary(COSMOS_CHAIN_ID, signer, text);
  } catch (err) {
    throw wrap(err);
  }
  const sig = pqSignatureOf(result);
  return `0x${Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** Has QoreX sign `text` and returns the whole signature object (both layers), for the backend to check. */
export async function signForServer(signer: string, text: string): Promise<unknown> {
  assertSignable(text);
  const native = nativeProvider();
  if (!can(native, "signArbitrary")) throw new QorexError("outdated", "This QoreX can't sign messages. Update QoreX.");
  try {
    const result = await native.signArbitrary(COSMOS_CHAIN_ID, signer, text);
    pqSignatureOf(result);
    return result;
  } catch (err) {
    throw wrap(err);
  }
}

/** Sends native messages through QoreX, which shows them and signs hybrid. */
export async function sendNative(messages: NativeMessage[], memo: string, gasLimit = 400_000): Promise<string> {
  const native = nativeProvider();
  if (!can(native, "signAndBroadcast")) throw new QorexError("outdated", "This QoreX can't send transactions. Update QoreX.");
  let res: { txHash: string; code: number };
  try {
    res = await native.signAndBroadcast({ chainId: COSMOS_CHAIN_ID, messages, memo, gasLimit });
  } catch (err) {
    throw wrap(err);
  }
  if (res.code !== 0) throw new QorexError("failed", `The chain refused the transaction (code ${res.code}).`);
  return res.txHash;
}
