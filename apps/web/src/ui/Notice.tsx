import { AlertTriangle, CheckCircle2, CircleDashed, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";

export type NoticeKind = "info" | "success" | "review" | "refused" | "error";

const STYLE: Record<NoticeKind, { box: string; icon: ReactNode; label: string }> = {
  info: { box: "border-ink/25 bg-card text-ink", icon: <Info aria-hidden size={18} />, label: "Note" },
  success: { box: "border-paid bg-paid-tint text-paid", icon: <CheckCircle2 aria-hidden size={18} />, label: "Done" },
  review: { box: "border-review bg-review-tint text-review", icon: <CircleDashed aria-hidden size={18} />, label: "Waiting" },
  refused: { box: "border-refused bg-refused-tint text-refused", icon: <XCircle aria-hidden size={18} />, label: "Refused" },
  error: { box: "border-refused bg-refused-tint text-refused", icon: <AlertTriangle aria-hidden size={18} />, label: "Problem" },
};

/** A plain-English status or refusal message: icon, word and colour together. */
export function Notice({ kind = "info", children, action }: { kind?: NoticeKind; children: ReactNode; action?: ReactNode }) {
  const s = STYLE[kind];
  const urgent = kind === "error" || kind === "refused";
  return (
    <div className={`notice flex items-start gap-3 border-l-4 border px-4 py-3 ${s.box}`} role={urgent ? "alert" : "status"}>
      <span className="mt-0.5 shrink-0">{s.icon}</span>
      <div className="min-w-0 flex-1">
        <span className="sr-only">{s.label}: </span>
        <p className="m-0 text-[15px] leading-6 break-words">{children}</p>
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}
