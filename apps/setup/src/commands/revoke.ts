/** The insurer ends the agent key's link at once. */
import { TESTNET, agentKeyFromSeed, relay } from "@maat/agent";
import { deriveUnifiedAccount, revokeAuthenticatorMsg } from "@qorechain/sdk";

import { promptMnemonic } from "../mnemonicPrompt.ts";
import { readSecrets } from "../secretsFile.ts";

export async function revoke(path: string, index: number, log = console.log): Promise<void> {
  const key = agentKeyFromSeed(readSecrets(path).agentKeySeed);
  const insurer = await deriveUnifiedAccount(await promptMnemonic("Insurer's recovery phrase (hidden): "), index);
  const msg = revokeAuthenticatorMsg({ owner: insurer.cosmos, scheme: "ed25519", pubkey: key.publicKey });
  const tx = await relay(TESTNET, insurer, [msg]);
  log(`Revoked the agent key's link: ${tx.hash}`);
}
