import { useState } from "react";
import { bytesToHex, parseEventLogs } from "viem";
import { usePublicClient } from "wagmi";

import { useWrite } from "../../app/Layout";
import { poolAbi } from "../../chain/generated/contracts";
import { Notice } from "../../ui/Notice";
import { refusalMessage } from "../../ui/refusals";
import { api, useSession } from "../session/useSession";
import { ClaimChat, type ChatLine } from "./ClaimChat";

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

async function sha256(bytes: Uint8Array): Promise<`0x${string}`> {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes))));
}

function base64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function FileClaim() {
  const publicClient = usePublicClient();
  const write = useWrite();
  const { getSession } = useSession();
  const [policyId, setPolicyId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<ChatLine[]>([]);
  const say = (l: ChatLine) => setLines((ls) => [...ls, l]);

  async function submit() {
    if (!file || !publicClient) return;
    setBusy(true);
    try {
      if (file.size > MAX_PHOTO_BYTES) throw new Error("That's too large. Photos can be up to 5 MB.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const session = await getSession();
      say({ from: "you", text: description || "(photo only)" });
      const { evidenceHash } = await api<{ evidenceHash: `0x${string}` }>("upload", { session, photoBase64: base64(bytes) });
      if (evidenceHash !== (await sha256(bytes))) throw new Error("The stored photo doesn't match this one.");
      const hash = await write("fileClaim", [BigInt(policyId), evidenceHash]);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      const [ev] = parseEventLogs({ abi: poolAbi, logs: receipt.logs, eventName: "ClaimFiled" });
      say({ from: "maat", text: `Claim ${ev?.args.claimId} is filed. Looking at your photo…` });
      const r = await api<{ reply: string }>("claim", { session, claimId: String(ev?.args.claimId), description });
      say({ from: "maat", text: r.reply });
    } catch (err) {
      say({ from: "maat", text: err instanceof Error && /^(That's too large|The stored photo)/.test(err.message) ? err.message : refusalMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  async function chat(text: string) {
    say({ from: "you", text });
    try {
      say({ from: "maat", text: (await api<{ reply: string }>("chat", { message: text })).reply });
    } catch (err) {
      say({ from: "maat", text: refusalMessage(err) });
    }
  }

  return (
    <section>
      <h1>File a claim</h1>
      <div className="card">
        <label htmlFor="policy">Policy number</label>
        <input id="policy" inputMode="numeric" value={policyId} onChange={(e) => setPolicyId(e.target.value.replace(/\D/g, ""))} />
        <label htmlFor="photo">Photo of the damage (JPEG or PNG, up to 5 MB)</label>
        <input id="photo" type="file" accept="image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <label htmlFor="what">What happened?</label>
        <textarea id="what" rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />
        <p>
          <button disabled={busy || !policyId || !file} onClick={() => void submit()}>
            Sign in with QoreX and file
          </button>
        </p>
        <p className="muted">Your photo is stored privately; only its fingerprint (SHA-256) goes on chain, and each photo can be used once.</p>
      </div>
      {lines.length > 0 && <ClaimChat lines={lines} busy={busy} onSend={(t) => void chat(t)} />}
      {busy && <Notice>Working…</Notice>}
    </section>
  );
}
