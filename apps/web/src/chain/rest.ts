/**
 * QoreChain REST (LCD) reads. The public endpoint sends
 * `Access-Control-Allow-Origin: *`, so the browser calls it directly.
 * Answers are size-limited before parsing.
 */

export const REST_URL = import.meta.env?.VITE_QORE_REST ?? "https://api-testnet.qore.host";
export const MAX_REST_BYTES = 2_000_000;

export class RestError extends Error {
  constructor(
    readonly status: number,
    readonly code: number | undefined,
    message: string,
  ) {
    super(message);
    this.name = "RestError";
  }
}

/** GET a REST path, optionally at a past block height. */
export async function restGet<T>(path: string, opts: { height?: bigint; fetchImpl?: typeof fetch } = {}): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (opts.height !== undefined) headers["x-cosmos-block-height"] = opts.height.toString();
  const res = await (opts.fetchImpl ?? fetch)(`${REST_URL}${path}`, { headers });
  const declared = Number(res.headers.get("content-length") ?? "0");
  if (declared > MAX_REST_BYTES) throw new RestError(res.status, undefined, "The network's answer is too large.");
  const text = await res.text();
  if (text.length > MAX_REST_BYTES) throw new RestError(res.status, undefined, "The network's answer is too large.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new RestError(res.status, undefined, `The network answered HTTP ${res.status} with no data.`);
  }
  if (!res.ok) {
    const b = body as { code?: number; message?: string };
    throw new RestError(res.status, b.code, b.message ?? `HTTP ${res.status}`);
  }
  return body as T;
}
