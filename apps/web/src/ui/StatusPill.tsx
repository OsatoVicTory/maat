import { Check, Circle, CircleDashed, Loader, Square, X } from "lucide-react";

export type Status = "paid" | "approved" | "review" | "rejected" | "paused" | "open" | "waiting" | "info";

const PILL: Record<Status, { word: string; cls: string; Icon: typeof Check }> = {
  paid: { word: "Paid", cls: "border-paid bg-paid-tint text-paid", Icon: Check },
  approved: { word: "Paid · approved by the insurer", cls: "border-paid bg-paid-tint text-paid", Icon: Check },
  review: { word: "With the insurer", cls: "border-review bg-review-tint text-review", Icon: CircleDashed },
  waiting: { word: "Waiting", cls: "border-review bg-review-tint text-review", Icon: CircleDashed },
  rejected: { word: "Rejected", cls: "border-refused bg-refused-tint text-refused", Icon: X },
  paused: { word: "Paused", cls: "border-paused bg-paused-tint text-paused", Icon: Square },
  info: { word: "Recorded", cls: "border-ink/40 bg-card text-ink", Icon: Circle },
  open: { word: "Checking…", cls: "border-review bg-review-tint text-review", Icon: Loader },
};

/** A claim or pool status: icon, word and colour, never colour alone. */
export function StatusPill({ status, label }: { status: Status; label?: string }) {
  const p = PILL[status];
  return (
    <span className={`inline-flex items-center gap-1.5 border px-2 py-1 font-mono text-[11px] font-bold uppercase leading-none tracking-[0.12em] whitespace-nowrap ${p.cls}`}>
      <p.Icon aria-hidden size={13} strokeWidth={2.5} />
      {label ?? p.word}
    </span>
  );
}
