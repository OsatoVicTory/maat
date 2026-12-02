import { useState } from "react";

export interface ChatLine {
  from: "you" | "maat";
  text: string;
}

/**
 * The claim thread: your words and Maat's structured replies, with no persona.
 * Messages are shown as text only; nothing in them is acted on.
 */
export function ClaimChat({ lines, busy, onSend }: { lines: ChatLine[]; busy: boolean; onSend: (text: string) => void }) {
  const [draft, setDraft] = useState("");
  return (
    <section className="card" aria-labelledby="thread">
      <h2 id="thread" className="eyebrow m-0 border-b border-ink/15 px-5 py-3">
        Your claim · thread
      </h2>
      <ol className="m-0 list-none space-y-3 px-5 py-4" aria-live="polite">
        {lines.map((l, i) => (
          <li key={i} className={l.from === "you" ? "border-l-2 border-ink/30 pl-3" : "border-l-2 border-crimson bg-paper py-2 pr-2 pl-3"}>
            <p className="m-0 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-muted">{l.from === "you" ? "You wrote" : "Maat replied"}</p>
            <p className="m-0 mt-1 text-[15px] leading-6 break-words">{l.text}</p>
          </li>
        ))}
      </ol>
      <form
        className="border-t border-ink/15 px-5 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
          onSend(draft.trim());
          setDraft("");
        }}
      >
        <label htmlFor="note" className="field-label">
          Add a note for the assessment
        </label>
        <div className="flex gap-2">
          <input id="note" className="field flex-1" value={draft} maxLength={500} onChange={(e) => setDraft(e.target.value)} />
          <button type="submit" className="btn-secondary" disabled={busy || !draft.trim()}>
            Send
          </button>
        </div>
        <p className="mt-1.5 mb-0 text-[13px] text-muted">Maat decides only within your policy's limits. Messages can't change a decision.</p>
      </form>
    </section>
  );
}
