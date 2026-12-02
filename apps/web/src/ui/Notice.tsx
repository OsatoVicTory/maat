import type { ReactNode } from "react";

export type NoticeKind = "info" | "success" | "error";

/** A plain-English status or refusal message. */
export function Notice({ kind = "info", children }: { kind?: NoticeKind; children: ReactNode }) {
  return (
    <p className={`notice notice-${kind}`} role={kind === "error" ? "alert" : "status"}>
      {children}
    </p>
  );
}
