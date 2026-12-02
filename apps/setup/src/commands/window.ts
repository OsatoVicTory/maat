/** Opens or renews the agent account's window, scoped to the pool. */
import { TESTNET, ensureWindow } from "@maat/agent";
import { deriveUnifiedAccount } from "@qorechain/sdk";

import { readSecrets } from "../secretsFile.ts";

export async function openWindow(path: string, pool: string, log = console.log): Promise<void> {
  const agent = await deriveUnifiedAccount(readSecrets(path).agentMnemonic, 0);
  const tx = await ensureWindow(TESTNET, agent, pool);
  log(tx ? `Opened the agent's window (the pool only): ${tx}` : "The agent's window is open with room to spare.");
}
