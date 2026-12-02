import { Check, Copy } from "lucide-react";
import { useState } from "react";

export function shortHash(h: string): string {
  const body = h.startsWith("0x") ? h.slice(2) : h;
  return body.length <= 12 ? h : `${h.startsWith("0x") ? "0x" : ""}${body.slice(0, 4)}…${body.slice(-4)}`;
}

/** Copies text and reports it politely to screen readers. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="inline-flex size-7 shrink-0 items-center justify-center text-muted hover:text-ink"
      aria-label={done ? "Copied" : label}
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      {done ? <Check aria-hidden size={15} /> : <Copy aria-hidden size={15} />}
      <span className="sr-only" aria-live="polite">
        {done ? "Copied" : ""}
      </span>
    </button>
  );
}

/**
 * A transaction hash or fingerprint: short form that expands to the full
 * value, with copy. Proof stays on testnet, so the label says so.
 */
export function Hash({ value, label, testnet = true }: { value: string; label: string; testnet?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="inline-flex max-w-full items-center gap-1 align-middle">
      <span className="sr-only">{label}: </span>
      <button
        type="button"
        className="min-h-6 max-w-full font-mono text-[13px] text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-crimson break-all text-left"
        aria-expanded={open}
        title={value}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? value : shortHash(value)}
      </button>
      {testnet && <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Testnet</span>}
      <CopyButton text={value} label={`Copy ${label.toLowerCase()}`} />
    </span>
  );
}
