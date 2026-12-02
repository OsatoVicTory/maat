/** Makes the agent's linked key and the agent account, and saves them to the secrets file. */
import { agentKeyFromSeed, newAgentKeySeed } from "@maat/agent";
import { deriveUnifiedAccount, generateMnemonic } from "@qorechain/sdk";

import { writeSecrets } from "../secretsFile.ts";

export async function init(path: string, log = console.log): Promise<void> {
  const agentKeySeed = newAgentKeySeed();
  const agentMnemonic = generateMnemonic(256);
  writeSecrets(path, { agentKeySeed, agentMnemonic });
  const account = await deriveUnifiedAccount(agentMnemonic, 0);
  log(`Saved the agent's secrets to ${path} (readable only by you).`);
  log(`Agent account: ${account.cosmos} (${account.evm}). Send it about 2 QOR for fees.`);
  log(`Agent key (ed25519): ${Buffer.from(agentKeyFromSeed(agentKeySeed).publicKey).toString("hex")}`);
  log("Deploy the pool with this agent account, then run register, link and window.");
}
