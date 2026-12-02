/**
 * The agent's secrets, kept in a local file readable only by its owner:
 * the linked key's seed and the agent account's mnemonic. They go to the
 * hosting provider's environment settings and nowhere else.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

export const SECRETS_FILE = ".maat-agent-secrets.json";

export interface AgentSecrets {
  kind: "maat-agent-secrets";
  version: 1;
  agentKeySeed: string;
  agentMnemonic: string;
}

export function writeSecrets(path: string, s: Omit<AgentSecrets, "kind" | "version">, overwrite = false): void {
  if (existsSync(path) && !overwrite) throw new Error(`${path} already exists; the agent already has keys. Move it away to make new ones.`);
  if (!/^[0-9a-f]{64}$/.test(s.agentKeySeed)) throw new Error("The agent key seed must be 32 bytes of hex");
  writeFileSync(path, `${JSON.stringify({ kind: "maat-agent-secrets", version: 1, ...s }, null, 2)}\n`, { mode: 0o600 });
}

export function readSecrets(path: string): AgentSecrets {
  if (!existsSync(path)) throw new Error(`No ${path} here. Run \`init\` first.`);
  const s = JSON.parse(readFileSync(path, "utf8")) as AgentSecrets;
  if (s.kind !== "maat-agent-secrets" || s.version !== 1) throw new Error(`${path} isn't a Maat secrets file.`);
  return s;
}
