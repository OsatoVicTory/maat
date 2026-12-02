import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { agentKeyFromSeed } from "../src/chain/agentKey.ts";
import { windowMessage } from "../src/chain/agentWindow.ts";
import { classifyReason } from "../src/chain/executionResult.ts";
import { MAX_LINK_SECONDS, PAY_CLAIM_SELECTOR, allowedPoolCall, linkMessages } from "../src/chain/link.ts";
import { sessionText } from "../src/session.ts";

const POOL = "0xe2D05Bb97C8f69A9629b6A82990b492376C1F371";
const INSURER = "qor1amjgr4dkcsv206hajnv9qskjegradn6uzg872r";
const SEED = "11".repeat(32);

describe("link", () => {
  it("allows only payClaim on the pool", () => {
    assert.equal(PAY_CLAIM_SELECTOR, "0xa04677b6");
    assert.equal(allowedPoolCall(POOL), "0xe2d05bb97c8f69a9629b6a82990b492376c1f371/0xa04677b6");
  });

  it("builds the rule and the link in one transaction, rule first", () => {
    const msgs = linkMessages({ chainId: "qorechain-diana", insurer: INSURER, pool: POOL, agentSeedHex: SEED, perClaimUqor: 3_000_000n, perDayUqor: 8_000_000n, expiryUnix: 1_800_000_000 });
    assert.equal(msgs.length, 2);
    assert.match(msgs[0].typeUrl, /MsgUpdateSpendingRules$/);
    assert.match(msgs[1].typeUrl, /MsgRegisterAuthenticator$/);
  });

  it("refuses caps that don't make sense", () => {
    const base = { chainId: "qorechain-diana", insurer: INSURER, pool: POOL as `0x${string}`, agentSeedHex: SEED, expiryUnix: 1 };
    assert.throws(() => linkMessages({ ...base, perClaimUqor: 0n, perDayUqor: 1n }));
    assert.throws(() => linkMessages({ ...base, perClaimUqor: 5n, perDayUqor: 1n }));
    assert.equal(MAX_LINK_SECONDS, 30 * 86_400);
  });
});

describe("agent key", () => {
  it("is a deterministic ed25519 key that signs and refuses bad seeds", () => {
    const k = agentKeyFromSeed(SEED);
    assert.equal(k.publicKey.length, 32);
    assert.equal(k.sign(new Uint8Array(32)).length, 64);
    assert.deepEqual(agentKeyFromSeed(SEED).publicKey, k.publicKey);
    assert.throws(() => agentKeyFromSeed("11"));
  });
});

describe("window and results", () => {
  it("scopes the agent's window to the pool", () => {
    const m = windowMessage("qor1g20e87mfehn6qm0uxpdcpxkmewpta8qhdr5fd9", POOL) as { value: { allowedTargets?: string[]; allowed_targets?: string[] } };
    const targets = (m.value.allowedTargets ?? m.value.allowed_targets ?? []).map((t) => t.toLowerCase());
    assert.deepEqual(targets, [POOL.toLowerCase()]);
  });

  it("classifies the chain's refusal reasons (saved from the testnet run)", () => {
    assert.equal(classifyReason("per-tx limit 3000000uqor exceeded (attempted 3500000): spending limit exceeded"), "perClaimCap");
    assert.equal(
      classifyReason("a linked key with a spending rule may call 0xe2D0… with data only if the rule lists the call in allowed_evm_calls"),
      "notAllowedCall",
    );
    assert.equal(classifyReason("daily limit 8000000uqor exceeded"), "dailyCap");
  });
});

describe("session text", () => {
  it("binds the chain, the pool and the holder", () => {
    assert.equal(
      sessionText(9800, POOL, "0x407a7Afd54669051862026dD874B4Cb88272B2E7", 4n, 1764633600n),
      "maat-v1|session|9800|0xe2d05bb97c8f69a9629b6a82990b492376c1f371|0x407a7afd54669051862026dd874b4cb88272b2e7|4|1764633600",
    );
  });
});
