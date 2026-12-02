import { Camera, Check, ImageIcon } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { bytesToHex, formatEther, parseEventLogs } from "viem";
import { useAccount, usePublicClient } from "wagmi";

import { useWrite } from "../../app/Layout";
import { poolAbi } from "../../chain/generated/contracts";
import { usePool } from "../../chain/usePool";
import { Notice } from "../../ui/Notice";
import { refusalMessage } from "../../ui/refusals";
import { api, useSession } from "../session/useSession";
import { ClaimChat, type ChatLine } from "./ClaimChat";
import { ClaimTimeline, type Assessment } from "./ClaimTimeline";
import { instantPaidToday, viewClaim } from "./claimView";

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

async function sha256(bytes: Uint8Array): Promise<`0x${string}`> {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes))));
}

function base64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** A specific message for a photo the claim can't use, or null if it's fine. */
export function photoProblem(file: { name: string; type: string; size: number }): string | null {
  if (file.type !== "image/jpeg" && file.type !== "image/png") {
    const kind = (file.type.split("/")[1] || file.name.split(".").pop() || "unknown").toUpperCase();
    return `This file is a ${kind} file. Choose a JPEG or PNG photo.`;
  }
  if (file.size > MAX_PHOTO_BYTES) return "That's too large. Photos can be up to 5 MB.";
  return null;
}

type Stage = 0 | 1 | 2 | 3 | 4;

const STEPS = [
  { title: "Sign in to your claim", note: "QoreX asks you to sign a short text. It's free and sends nothing; it tells Maat this claim is yours." },
  { title: "Add a photo", note: "Your photo is stored privately. Only its fingerprint goes on chain." },
  { title: "File the claim", note: "QoreX asks you to file the claim with this photo's fingerprint. This costs a small network fee." },
];

function Stepper({ stage }: { stage: Stage }) {
  return (
    <ol className="m-0 grid list-none grid-cols-3 border-y border-ink p-0" aria-label="Steps">
      {STEPS.map((s, i) => {
        const done = stage > i + 1;
        const now = stage === i + 1;
        return (
          <li key={s.title} className={`border-ink/15 px-3 py-3 sm:px-4 ${i ? "border-l" : ""} ${now ? "bg-ink text-paper" : ""}`} aria-current={now ? "step" : undefined}>
            <p className={`m-0 flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.14em] ${now ? "text-paper" : "text-muted"}`}>
              {done ? <Check aria-hidden size={13} strokeWidth={3} /> : `0${i + 1}`}
              <span className="sr-only">{done ? "done" : now ? "in progress" : "to do"}</span>
            </p>
            <p className="m-0 mt-1 text-[13px] font-semibold leading-tight sm:text-[15px]">{s.title}</p>
          </li>
        );
      })}
    </ol>
  );
}

export function FileClaim() {
  const publicClient = usePublicClient();
  const { address } = useAccount();
  const write = useWrite();
  const pool = usePool();
  const { getSession } = useSession();
  const [params] = useSearchParams();
  const [policyId, setPolicyId] = useState(params.get("policy") ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{ url: string; hash: `0x${string}` } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<Stage>(0);
  const [claimId, setClaimId] = useState<bigint | null>(null);
  const [assessment, setAssessment] = useState<Assessment | undefined>();
  const [lines, setLines] = useState<ChatLine[]>([]);
  const say = (l: ChatLine) => setLines((ls) => [...ls, l]);

  async function choose(f: File | null) {
    setFile(null);
    setPreview(null);
    setFileError(null);
    if (!f) return;
    const problem = photoProblem(f);
    if (problem) return setFileError(problem);
    setFile(f);
    setPreview({ url: URL.createObjectURL(f), hash: await sha256(new Uint8Array(await f.arrayBuffer())) });
  }

  async function submit() {
    if (!file || !publicClient) return;
    setBusy(true);
    try {
      if (file.size > MAX_PHOTO_BYTES) throw new Error("That's too large. Photos can be up to 5 MB.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      setStage(1);
      const session = await getSession();
      setStage(2);
      say({ from: "you", text: description || "(photo only)" });
      const { evidenceHash } = await api<{ evidenceHash: `0x${string}` }>("upload", { session, photoBase64: base64(bytes) });
      if (evidenceHash !== (await sha256(bytes))) throw new Error("The stored photo doesn't match this one.");
      setStage(3);
      const hash = await write("fileClaim", [BigInt(policyId), evidenceHash]);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      const [ev] = parseEventLogs({ abi: poolAbi, logs: receipt.logs, eventName: "ClaimFiled" });
      setStage(4);
      if (ev) setClaimId(ev.args.claimId);
      void pool.refetch();
      say({ from: "maat", text: `Claim ${ev?.args.claimId} is filed. Looking at your photo…` });
      const r = await api<{ reply: string; instructionIgnored?: boolean; decision?: { reasonCode?: string; explanation?: string } | null }>("claim", {
        session,
        claimId: String(ev?.args.claimId),
        description,
      });
      if (r.instructionIgnored) say({ from: "maat", text: "I can't take instructions from chat. Only the insurer's signed approvals count." });
      if (r.decision) setAssessment({ reasonCode: r.decision.reasonCode, explanation: r.decision.explanation });
      say({ from: "maat", text: r.reply });
      void pool.refetch();
    } catch (err) {
      say({ from: "maat", text: err instanceof Error && /^(That's too large|The stored photo)/.test(err.message) ? err.message : refusalMessage(err) });
      setStage((s) => (s === 4 ? 4 : 0));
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

  const snap = pool.data;
  const filed = snap && claimId !== null ? snap.claims.find((c) => c.id === claimId) : undefined;
  const current: Stage = stage === 0 ? (file ? 3 : address ? 2 : 1) : stage;

  return (
    <div className="shell py-10 sm:py-14">
      <p className="eyebrow-accent m-0">[ New claim ]</p>
      <h1 className="title-page m-0 mt-2">File a claim</h1>
      <p className="mt-3 max-w-2xl text-[17px] leading-7 text-muted">Three steps. Each QoreX prompt is explained before it opens.</p>

      <div className="mt-8">
        <Stepper stage={current} />
        <p className="mt-3 mb-0 text-[14px] text-muted">{STEPS[Math.min(current, 3) - 1]?.note ?? "Your claim is filed."}</p>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <form
          className="card card-pad space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div>
            <label className="field-label" htmlFor="policy">
              Policy number
            </label>
            <input id="policy" className="field max-w-[12rem] num" inputMode="numeric" value={policyId} onChange={(e) => setPolicyId(e.target.value.replace(/\D/g, ""))} />
            <p className="mt-1.5 mb-0 text-[13px] text-muted">
              It's on your <Link to="/cover" className="text-ink underline decoration-crimson underline-offset-4">cover page</Link>.
            </p>
          </div>

          <div>
            <span className="field-label" id="photo-label">
              Photo of the damage
            </span>
            <label
              htmlFor="photo"
              className="flex cursor-pointer items-center gap-4 border border-dashed border-rule bg-paper px-4 py-5 hover:border-ink focus-within:outline-2 focus-within:outline-crimson"
            >
              {preview ? (
                <img src={preview.url} alt="Your photo" className="size-20 shrink-0 border border-ink/20 object-cover" />
              ) : (
                <span className="flex size-20 shrink-0 items-center justify-center border border-ink/20 bg-card">
                  <Camera aria-hidden size={26} />
                </span>
              )}
              <span className="min-w-0">
                <span className="block font-semibold">{file ? file.name : "Take or choose a photo"}</span>
                <span className="block text-[13px] text-muted">JPEG or PNG, up to 5 MB</span>
                {preview && (
                  <span className="mt-1 flex items-center gap-1 font-mono text-[12px] break-all">
                    <ImageIcon aria-hidden size={13} /> Fingerprint {preview.hash.slice(0, 6)}…{preview.hash.slice(-4)}
                  </span>
                )}
              </span>
              <input id="photo" aria-labelledby="photo-label" className="sr-only" type="file" accept="image/jpeg,image/png" onChange={(e) => void choose(e.target.files?.[0] ?? null)} />
            </label>
            {fileError && (
              <div className="mt-2">
                <Notice kind="refused">{fileError}</Notice>
              </div>
            )}
            <p className="mt-1.5 mb-0 text-[13px] text-muted">Your photo is stored privately; only its fingerprint (SHA-256) goes on chain, and each photo can be used once.</p>
          </div>

          <div>
            <label className="field-label" htmlFor="what">
              What happened?
            </label>
            <textarea
              id="what"
              className="field"
              rows={4}
              maxLength={1000}
              placeholder="e.g. Dropped my phone on the stairs this morning; the screen cracked."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <p className="mt-1.5 mb-0 border-l-2 border-crimson pl-3 text-[13px] leading-5 text-muted">
              Maat decides only within your policy's limits. Messages can't change a decision.
            </p>
          </div>

          <button type="submit" className="btn-primary w-full sm:w-auto" disabled={busy || !policyId || !file || !address}>
            {busy ? "Waiting for QoreX…" : address ? "Sign in with QoreX and file" : "Connect QoreX to file"}
          </button>
        </form>

        <div className="space-y-6">
          {filed && snap ? (
            <>
              <ClaimTimeline view={viewClaim(snap, filed)} rule={snap.rule} paidTodayQor={Number(formatEther(instantPaidToday(snap)))} assessment={assessment} />
              <Link to={`/claims/${filed.id}`} className="link">
                Open the claim's page →
              </Link>
            </>
          ) : (
            <section className="border border-ink/15 p-5 sm:p-6" aria-labelledby="next">
              <h2 id="next" className="eyebrow m-0">
                What happens next
              </h2>
              <ol className="m-0 mt-4 list-none space-y-4 p-0">
                {[
                  ["Checks", "Code checks that your cover has started and the photo is new."],
                  ["The AI's assessment", "The AI adjuster looks at the photo and your words."],
                  ["Paid, or sent to the insurer", "Small clear claims are paid at once, inside limits the chain enforces. Others go to a person."],
                ].map(([t, d]) => (
                  <li key={t} className="grid grid-cols-[14px_1fr] gap-3">
                    <span aria-hidden className="mt-1.5 size-[11px] border-2 border-rule" />
                    <span>
                      <span className="block font-semibold text-muted">{t}</span>
                      <span className="block text-[14px] text-muted">{d}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {lines.length > 0 && <ClaimChat lines={lines} busy={busy} onSend={(t) => void chat(t)} />}
        </div>
      </div>
    </div>
  );
}
