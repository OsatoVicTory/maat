/** Shows the insurer's rule, the agent key's link and expiry, and the agent account's window. */
import { TESTNET, agentKeyFromSeed } from "@maat/agent";
import { deriveUnifiedAccount, fetchAuthenticators, fetchEvmWindow, fetchSpendingRules } from "@qorechain/sdk";

import { readSecrets } from "../secretsFile.ts";

export async function status(path: string, insurer: string, log = console.log): Promise<void> {
  const s = readSecrets(path);
  const keyHex = Buffer.from(agentKeyFromSeed(s.agentKeySeed).publicKey).toString("hex");
  const agent = await deriveUnifiedAccount(s.agentMnemonic, 0);
  const rules = await fetchSpendingRules({ rest: TESTNET.rest, address: insurer });
  const link = (await fetchAuthenticators({ rest: TESTNET.rest, address: insurer })).find((a) => a.pubkeyHex === keyHex);
  const w = await fetchEvmWindow({ rest: TESTNET.rest, address: agent.cosmos });
  const rule = rules.rules.find((r) => r.enabled);
  log(`Rule: ${rule ? `${Number(rule.perTxLimit) / 1e6} QOR per claim, ${Number(rule.dailyLimit) / 1e6} QOR per day, calls ${rule.allowedEvmCalls.join(", ")}` : "none"}`);
  log(`Agent key link: ${link ? (link.revoked ? "revoked" : `active until ${new Date(Number(link.expiryUnix) * 1000).toISOString()}`) : "not linked"}`);
  log(`Agent window: ${w.found ? `${w.live ? "live" : "not usable"}, ${w.remainingBlocks} blocks and ${w.remainingTxs} transactions left` : "none"}`);
}
