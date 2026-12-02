/**
 * Reads a mnemonic from the terminal without echoing it. The mnemonic stays
 * in memory only for the command that asked for it and is never written.
 */
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

export async function promptMnemonic(question = "Recovery phrase (hidden): "): Promise<string> {
  if (!process.stdin.isTTY) throw new Error("Run this in a terminal: the recovery phrase is read from a hidden prompt.");
  let muted = false;
  const output = new Writable({
    write(chunk, _enc, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  process.stdout.write(question);
  muted = true;
  try {
    const answer = await new Promise<string>((resolve) => rl.question("", resolve));
    return answer.trim().split(/\s+/).join(" ");
  } finally {
    rl.close();
    process.stdout.write("\n");
  }
}
