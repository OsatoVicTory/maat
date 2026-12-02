import { useState } from "react";

export interface ChatLine {
  from: "you" | "maat";
  text: string;
}

/** The claim conversation. Messages are shown as text only; nothing in them is acted on. */
export function ClaimChat({ lines, busy, onSend }: { lines: ChatLine[]; busy: boolean; onSend: (text: string) => void }) {
  const [draft, setDraft] = useState("");
  return (
    <div className="card" aria-live="polite">
      {lines.map((l, i) => (
        <p key={i} style={{ textAlign: l.from === "you" ? "right" : "left" }}>
          <strong>{l.from === "you" ? "You" : "Maat"}:</strong> {l.text}
        </p>
      ))}
      <div className="row">
        <input aria-label="Message" value={draft} maxLength={500} onChange={(e) => setDraft(e.target.value)} style={{ flex: 1 }} />
        <button
          className="secondary"
          disabled={busy || !draft.trim()}
          onClick={() => {
            onSend(draft.trim());
            setDraft("");
          }}
        >
          Send
        </button>
      </div>
    </div>
  );
}
