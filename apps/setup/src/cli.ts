/**
 * Maat setup tool, run by the insurer on their own machine.
 *
 *   pnpm --filter setup setup init
 *   pnpm --filter setup setup register
 *   pnpm --filter setup setup link --pool 0x… [--per-claim 30] [--per-day 150] [--days 30] [--index 0]
 *   pnpm --filter setup setup window --pool 0x…
 *   pnpm --filter setup setup env --insurer qor1… --pool 0x…
 *   pnpm --filter setup setup status --insurer qor1…
 *   pnpm --filter setup setup revoke [--index 0]
 *
 * The agent's secrets live in .maat-agent-secrets.json (owner-only); the
 * insurer's recovery phrase is read from a hidden prompt and never saved.
 */
import { env } from "./commands/env.ts";
import { init } from "./commands/init.ts";
import { link } from "./commands/link.ts";
import { register } from "./commands/register.ts";
import { revoke } from "./commands/revoke.ts";
import { status } from "./commands/status.ts";
import { openWindow } from "./commands/window.ts";
import { SECRETS_FILE } from "./secretsFile.ts";

function opt(args: string[], name: string, fallback?: string): string {
  const i = args.indexOf(name);
  const v = i >= 0 ? args[i + 1] : fallback;
  if (v === undefined) throw new Error(`${name} is required`);
  return v;
}

function pool(args: string[]): `0x${string}` {
  const p = opt(args, "--pool");
  if (!/^0x[0-9a-fA-F]{40}$/.test(p)) throw new Error("--pool must be the pool's 0x address");
  return p as `0x${string}`;
}

async function main(): Promise<void> {
  const [cmd, ...args] = process.argv.slice(2);
  const file = opt(args, "--secrets", SECRETS_FILE);
  switch (cmd) {
    case "init":
      return init(file);
    case "register":
      return register(file);
    case "link":
      return link(file, {
        pool: pool(args),
        perClaimQor: Number(opt(args, "--per-claim", "30")),
        perDayQor: Number(opt(args, "--per-day", "150")),
        days: Number(opt(args, "--days", "30")),
        index: Number(opt(args, "--index", "0")),
      });
    case "window":
      return openWindow(file, pool(args));
    case "env":
      return env(file, opt(args, "--insurer"), pool(args));
    case "status":
      return status(file, opt(args, "--insurer"));
    case "revoke":
      return revoke(file, Number(opt(args, "--index", "0")));
    default:
      console.error("Commands: init | register | link | window | env | status | revoke (see the comment at the top of src/cli.ts)");
      process.exitCode = 1;
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
