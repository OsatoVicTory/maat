import { afterEach, describe, expect, it, vi } from "vitest";

import { QorexError, connectNative, pqSignatureOf, sendNative, signText } from "../src/qorex/signer";

function b64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

function install(native: Record<string, unknown> | undefined) {
  vi.stubGlobal("window", native ? { qorex: { native } } : {});
}

afterEach(() => vi.unstubAllGlobals());

describe("QoreX native lane", () => {
  it("reports a missing wallet", async () => {
    install(undefined);
    await expect(connectNative()).rejects.toMatchObject({ kind: "missing" });
  });

  it("connects on the testnet and returns the qor1 address", async () => {
    const enable = vi.fn().mockResolvedValue(undefined);
    install({ enable, getKey: vi.fn().mockResolvedValue({ bech32Address: "qor1abc" }) });
    await expect(connectNative()).resolves.toBe("qor1abc");
    expect(enable).toHaveBeenCalledWith("qorechain-diana");
  });

  it("returns the ML-DSA-87 signature as hex", async () => {
    const sig = new Uint8Array(4627).fill(9);
    const signArbitrary = vi.fn().mockResolvedValue({ pq: { algorithmId: 1, signature: b64(sig) } });
    install({ capabilities: ["signArbitrary"], signArbitrary });
    const hex = await signText("qor1abc", "maat-v1|approve|x");
    expect(hex).toBe("0x" + "09".repeat(4627));
    expect(signArbitrary).toHaveBeenCalledWith("qorechain-diana", "qor1abc", "maat-v1|approve|x");
  });

  it("refuses a signature of the wrong size or none at all", () => {
    expect(() => pqSignatureOf({ pq: { signature: b64(new Uint8Array(10)) } })).toThrow(QorexError);
    expect(() => pqSignatureOf({ classical: {} })).toThrow(/no post-quantum signature/);
  });

  it("maps a refusal in the wallet to declined", async () => {
    install({ capabilities: ["signArbitrary"], signArbitrary: vi.fn().mockRejectedValue({ code: 4001, message: "QoreX: signature rejected" }) });
    await expect(signText("qor1abc", "maat-v1|approve|x")).rejects.toMatchObject({ kind: "declined" });
  });

  it("never asks QoreX to sign a reserved text", async () => {
    const signArbitrary = vi.fn();
    install({ capabilities: ["signArbitrary"], signArbitrary });
    await expect(signText("qor1abc", "qorechain-msg-v1|evil")).rejects.toThrow();
    expect(signArbitrary).not.toHaveBeenCalled();
  });

  it("reports a chain refusal and a message QoreX can't show", async () => {
    install({ capabilities: ["signAndBroadcast"], signAndBroadcast: vi.fn().mockResolvedValue({ txHash: "AB", code: 5 }) });
    await expect(sendNative([], "m")).rejects.toMatchObject({ kind: "failed" });
    install({
      capabilities: ["signAndBroadcast"],
      signAndBroadcast: vi.fn().mockRejectedValue(new Error("QoreX cannot show what /x.Msg does, so it will not sign it")),
    });
    await expect(sendNative([], "m")).rejects.toMatchObject({ kind: "refused" });
  });

  it("sends on the testnet and returns the hash", async () => {
    const signAndBroadcast = vi.fn().mockResolvedValue({ txHash: "ABC", code: 0 });
    install({ capabilities: ["signAndBroadcast"], signAndBroadcast });
    await expect(sendNative([{ typeUrl: "/t", value: new Uint8Array([1]) }], "maat:test")).resolves.toBe("ABC");
    expect(signAndBroadcast.mock.calls[0][0]).toMatchObject({ chainId: "qorechain-diana", memo: "maat:test" });
  });
});
