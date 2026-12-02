/**
 * The API routes' logic, independent of the host: Vercel Functions in
 * `apps/web/api/*.ts` and the local server both call these.
 */
import { fetchAuthenticators, fetchEvmWindow, fetchSpendingRules, deriveUnifiedAccount, evmToQor } from "@qorechain/sdk";
import { formatEther, type Hex } from "viem";

import { loadConfig, type AgentConfig } from "./config.ts";
import { agentKeyFromSeed } from "./chain/agentKey.ts";
import { evmClient, readClaim } from "./chain/claims.ts";
import { relayApproval, relayPause } from "./chain/instructions.ts";
import { poolAbi } from "./chain/poolAbi.ts";
import { bigintField, handle, HttpError, json, readJson } from "./http.ts";
import { mimeOf, photoStore } from "./photoStore.ts";
import { looksLikeInstruction, reply } from "./replies.ts";
import { checkSession, type Session } from "./session.ts";
import { MAX_PHOTO_BYTES, runTurn, sha256Hex } from "./turn.ts";

let cached: AgentConfig | null = null;
const config = () => (cached ??= loadConfig());

async function ruleCapQor(cfg: AgentConfig): Promise<number> {
  const rules = await fetchSpendingRules({ rest: cfg.network.rest, address: cfg.insurer });
  const rule = rules.rules.find((r) => r.enabled);
  return rule ? Number(rule.perTxLimit) / 1e6 : 0;
}

/** POST {session, photoBase64}: stores the photo privately by its SHA-256 and returns the hash. */
export const upload = (request: Request) =>
  handle(async () => {
    const cfg = config();
    const body = await readJson<{ session: Session; photoBase64: string }>(request, Math.ceil((MAX_PHOTO_BYTES * 4) / 3) + MAX_PHOTO_BYTES / 8);
    await checkSession(cfg.network, cfg.pool, body.session);
    if (typeof body.photoBase64 !== "string") throw new HttpError(400, "No photo.");
    const bytes = new Uint8Array(Buffer.from(body.photoBase64, "base64"));
    if (bytes.length === 0 || bytes.length > MAX_PHOTO_BYTES) throw new HttpError(413, reply("tooLarge"));
    const mime = mimeOf(bytes);
    if (!mime) throw new HttpError(415, "Photos must be JPEG or PNG.");
    const hash = sha256Hex(bytes);
    await photoStore().save(hash, { bytes, mime });
    return json({ evidenceHash: hash });
  });

/** POST {session, claimId, description}: one assessment turn. */
export const claim = (request: Request) =>
  handle(async () => {
    const cfg = config();
    const body = await readJson<{ session: Session; claimId: string; description?: string }>(request);
    const holder = await checkSession(cfg.network, cfg.pool, body.session);
    const claimId = bigintField(body.claimId, "claimId");
    const description = String(body.description ?? "").slice(0, 2000);
    const client = evmClient(cfg.network);
    const view = await readClaim(client, cfg.pool, claimId, 0);
    if (view.holder.toLowerCase() !== holder.toLowerCase()) return json({ code: "notHolder", reply: reply("notHolder") }, 403);
    const stored = await photoStore().load(view.evidenceHash);
    if (!stored) return json({ code: "photoMismatch", reply: reply("photoMismatch") }, 404);
    const result = await runTurn(cfg, client, { claimId, holder, description, photo: stored.bytes, mime: stored.mime }, await ruleCapQor(cfg));
    return json({ ...result, instructionIgnored: looksLikeInstruction(description) });
  });

/** POST a chat message that isn't a claim: instructions never move money. */
export const chat = (request: Request) =>
  handle(async () => {
    const body = await readJson<{ message?: string }>(request);
    const text = String(body.message ?? "");
    return json({ reply: looksLikeInstruction(text) ? reply("instruction") : "Tell me what happened and attach a photo to file a claim." });
  });

/** POST {claimId, amountWei, nonce, expiry, signature}: relays the insurer's signed approval. */
export const approve = (request: Request) =>
  handle(async () => {
    const cfg = config();
    const b = await readJson<Record<string, unknown>>(request);
    const tx = await relayApproval(cfg, evmClient(cfg.network), {
      claimId: bigintField(b.claimId, "claimId"),
      amountWei: bigintField(b.amountWei, "amountWei"),
      nonce: bigintField(b.nonce, "nonce"),
      expiry: bigintField(b.expiry, "expiry"),
      signature: String(b.signature) as Hex,
    });
    return json({ txHash: tx });
  });

/** POST {paused, nonce, expiry, signature}: relays the insurer's signed pause or resume. */
export const instruct = (request: Request) =>
  handle(async () => {
    const cfg = config();
    const b = await readJson<Record<string, unknown>>(request);
    if (typeof b.paused !== "boolean") throw new HttpError(400, "paused must be true or false.");
    const tx = await relayPause(cfg, evmClient(cfg.network), {
      paused: b.paused,
      nonce: bigintField(b.nonce, "nonce"),
      expiry: bigintField(b.expiry, "expiry"),
      signature: String(b.signature) as Hex,
    });
    return json({ txHash: tx });
  });

/** GET: the agent's caps, link expiry, window and the pool's reserve, for the dashboard. */
export const status = () =>
  handle(async () => {
    const cfg = config();
    const client = evmClient(cfg.network);
    const key = agentKeyFromSeed(cfg.agentKeySeed);
    const keyHex = Buffer.from(key.publicKey).toString("hex");
    const agent = await deriveUnifiedAccount(cfg.agentMnemonic, cfg.agentAccountIndex);
    const [rules, auths, window, reserve, paused] = await Promise.all([
      fetchSpendingRules({ rest: cfg.network.rest, address: cfg.insurer }),
      fetchAuthenticators({ rest: cfg.network.rest, address: cfg.insurer }),
      fetchEvmWindow({ rest: cfg.network.rest, address: agent.cosmos }),
      client.getBalance({ address: cfg.pool }),
      client.readContract({ address: cfg.pool, abi: poolAbi, functionName: "paused" }),
    ]);
    const link = (auths as { pubkeyHex?: string; expiryUnix?: bigint | string; revoked?: boolean }[]).find((a) => a.pubkeyHex === keyHex && !a.revoked);
    const rule = rules.rules.find((r) => r.enabled);
    return json({
      pool: cfg.pool,
      insurer: cfg.insurer,
      agentAccount: agent.evm,
      agentAccountQor: evmToQor(agent.evm),
      paused,
      reserveQor: formatEther(reserve),
      perClaimQor: rule ? Number(rule.perTxLimit) / 1e6 : null,
      perDayQor: rule ? Number(rule.dailyLimit) / 1e6 : null,
      linkExpiryUnix: link?.expiryUnix?.toString() ?? null,
      window,
    });
  });

/** POST {session, claimId}: the claim's photo, for the insurer (session signed by the insurer's account). */
export const photo = (request: Request) =>
  handle(async () => {
    const cfg = config();
    const body = await readJson<{ session: Session; claimId: string }>(request);
    const signer = await checkSession(cfg.network, cfg.pool, body.session);
    if (evmToQor(signer) !== cfg.insurer) throw new HttpError(403, "Only the insurer can see claim photos.");
    const view = await readClaim(evmClient(cfg.network), cfg.pool, bigintField(body.claimId, "claimId"), 0);
    const stored = await photoStore().load(view.evidenceHash);
    if (!stored) throw new HttpError(404, "The photo isn't in the store.");
    return new Response(Buffer.from(stored.bytes), { headers: { "content-type": stored.mime, "cache-control": "no-store" } });
  });
