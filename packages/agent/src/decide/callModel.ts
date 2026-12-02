/**
 * One call to the plugged-in, OpenAI-compatible AI endpoint, with the claim
 * photo as image input. Tries `/v1/chat/completions`, then
 * `/v1/proxy/chat/completions` on 404. Reads `/v1/models` once per instance
 * for the first model and the parameters it supports, and sends the JSON
 * response format only when listed. Any failure is an UnusableAnswer.
 */
import { MAX_ANSWER_BYTES, UnusableAnswer, parseDecision, type Decision } from "./schema.ts";
import { systemPrompt, userText } from "./prompt.ts";

export interface ModelSettings {
  endpoint: string;
  key: string;
  model?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

interface ModelInfo {
  id: string;
  params: string[];
}

const modelCache = new Map<string, ModelInfo>();

async function modelInfo(s: ModelSettings): Promise<ModelInfo> {
  const cacheKey = `${s.endpoint}|${s.model ?? ""}`;
  const hit = modelCache.get(cacheKey);
  if (hit) return hit;
  const res = await (s.fetchImpl ?? fetch)(`${s.endpoint}/v1/models`, { headers: { authorization: `Bearer ${s.key}` } });
  if (!res.ok) throw new UnusableAnswer(`models list HTTP ${res.status}`);
  const body = (await res.json()) as { data?: { id: string; supported_parameters?: string[] }[] };
  const list = body.data ?? [];
  const chosen = s.model ? list.find((m) => m.id === s.model) ?? { id: s.model } : list[0];
  if (!chosen) throw new UnusableAnswer("the endpoint lists no model");
  const info = { id: chosen.id, params: (chosen as { supported_parameters?: string[] }).supported_parameters ?? [] };
  modelCache.set(cacheKey, info);
  return info;
}

export interface ModelAnswer {
  decision: Decision;
  model: string;
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  ms: number;
}

export async function callModel(
  s: ModelSettings,
  input: { photo: Uint8Array; mime: "image/jpeg" | "image/png"; description: string; maxPayoutQor: number },
): Promise<ModelAnswer> {
  const started = Date.now();
  const info = await modelInfo(s);
  const body: Record<string, unknown> = {
    model: info.id,
    max_tokens: 400,
    temperature: 0,
    messages: [
      { role: "system", content: systemPrompt(input.maxPayoutQor) },
      {
        role: "user",
        content: [
          { type: "text", text: userText(input) },
          { type: "image_url", image_url: { url: `data:${input.mime};base64,${Buffer.from(input.photo).toString("base64")}` } },
        ],
      },
    ],
  };
  if (info.params.includes("response_format")) body.response_format = { type: "json_object" };
  if (info.params.includes("chat_template_kwargs")) body.chat_template_kwargs = { enable_thinking: false };

  const post = (path: string) =>
    (s.fetchImpl ?? fetch)(`${s.endpoint}${path}`, {
      method: "POST",
      headers: { authorization: `Bearer ${s.key}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(s.timeoutMs ?? 45_000),
    });
  let res: Response;
  try {
    res = await post("/v1/chat/completions");
    if (res.status === 404) res = await post("/v1/proxy/chat/completions");
  } catch (err) {
    throw new UnusableAnswer(`endpoint unreachable: ${(err as Error).name}`);
  }
  if (!res.ok) throw new UnusableAnswer(`endpoint HTTP ${res.status}`);
  const text = await res.text();
  if (text.length > 4 * MAX_ANSWER_BYTES) throw new UnusableAnswer("response too large");
  let parsed: { choices?: { finish_reason?: string; message?: { content?: string; refusal?: string } }[]; usage?: ModelAnswer["usage"] };
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new UnusableAnswer("response not JSON");
  }
  const choice = parsed.choices?.[0];
  if (!choice || choice.message?.refusal) throw new UnusableAnswer("the model refused");
  if (choice.finish_reason && choice.finish_reason !== "stop") throw new UnusableAnswer(`finish reason ${choice.finish_reason}`);
  const decision = parseDecision(choice.message?.content ?? "", input.maxPayoutQor);
  return { decision, model: info.id, usage: parsed.usage, ms: Date.now() - started };
}

/** For tests: forget the cached model list. */
export function resetModelCache(): void {
  modelCache.clear();
}
