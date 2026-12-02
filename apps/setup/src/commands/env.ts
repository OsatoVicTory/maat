/** Prints the settings to paste into the hosting provider's environment. They include secrets: paste them, never share them. */
import { readSecrets } from "../secretsFile.ts";

export function env(path: string, insurer: string, pool: string, log = console.log): void {
  const s = readSecrets(path);
  log("# Paste these into the project's environment settings. Never commit them.");
  log(`AGENT_KEY_SEED=${s.agentKeySeed}`);
  log(`AGENT_MNEMONIC=${s.agentMnemonic}`);
  log(`INSURER_ADDRESS=${insurer}`);
  log(`POOL_ADDRESS=${pool}`);
  log("AI_ENDPOINT=<your OpenAI-compatible endpoint>");
  log("AI_KEY=<its key>");
  log("# AI_MODEL is optional: without it the endpoint's first listed model is used.");
}
