import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { readSecrets, writeSecrets } from "../src/secretsFile.ts";

describe("secrets file", () => {
  const dir = mkdtempSync(join(tmpdir(), "maat-"));
  const path = join(dir, "s.json");

  it("round-trips and never overwrites by accident", () => {
    writeSecrets(path, { agentKeySeed: "ab".repeat(32), agentMnemonic: "test words" });
    assert.equal(readSecrets(path).agentKeySeed, "ab".repeat(32));
    assert.throws(() => writeSecrets(path, { agentKeySeed: "cd".repeat(32), agentMnemonic: "x" }), /already exists/);
  });

  it("refuses a malformed seed and a missing file", () => {
    assert.throws(() => writeSecrets(join(dir, "t.json"), { agentKeySeed: "zz", agentMnemonic: "x" }), /32 bytes/);
    assert.throws(() => readSecrets(join(dir, "missing.json")), /Run `init` first/);
  });
});
