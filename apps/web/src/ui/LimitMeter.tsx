/**
 * A bullet-graph limit meter: the featured bar from zero, and the cap drawn
 * as a solid wall the chain enforces. A refused attempt shows as a hatched
 * stub past the wall; it never extends the filled bar.
 */

/** Share of the track the wall sits at; the rest shows refused attempts. */
export const WALL_AT = 0.86;

export function fmtQor(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

/** Bar width as a percentage of the track, clamped at the wall. */
export function barPercent(value: number, cap: number): number {
  if (!(cap > 0) || !(value > 0)) return 0;
  return Math.min(value / cap, 1) * WALL_AT * 100;
}

export interface LimitMeterProps {
  label: string;
  value: number | null;
  cap: number | null;
  tone?: "paid" | "review" | "ink";
  /** Amount a refused payout asked for, drawn past the wall. */
  refusedAsk?: number;
  /** Instant payouts are off: the track is hatched grey. */
  off?: string;
  note?: string;
  valueText?: string;
  compact?: boolean;
}

const TONE = { paid: "bg-paid", review: "bg-review", ink: "bg-ink" };

export function LimitMeter({ label, value, cap, tone = "paid", refusedAsk, off, note, valueText, compact }: LimitMeterProps) {
  const known = value !== null && cap !== null;
  const text =
    valueText ?? (off ? off : known ? `${fmtQor(value)} of ${fmtQor(cap)} QOR` : cap !== null ? `Unavailable · limit ${fmtQor(cap)} QOR` : "Unavailable");
  return (
    <div className={compact ? "" : "py-1"}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-ink">{label}</span>
        <span className="num text-right text-[14px] font-semibold text-ink">{text}</span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={cap ?? undefined}
        aria-valuenow={value ?? undefined}
        aria-valuetext={`${text}${note ? `; ${note}` : ""}`}
        className={`relative h-4 border border-rule ${off ? "hatch-off bg-card" : "bg-track"}`}
      >
        {!off && known && <div className={`meter-bar absolute inset-y-0 left-0 ${TONE[tone]}`} style={{ width: `${barPercent(value, cap)}%` }} />}
        {refusedAsk !== undefined && refusedAsk > 0 && (
          <div className="hatch-refused absolute inset-y-0 border-l border-refused" style={{ left: `${WALL_AT * 100}%`, right: 0 }} />
        )}
        {cap !== null && (
          <div aria-hidden className="absolute -top-1.5 -bottom-1.5 w-[3px] -translate-x-1/2 bg-ink" style={{ left: `${WALL_AT * 100}%` }} />
        )}
      </div>
      {(note || refusedAsk) && (
        <p className="mt-1.5 text-[13px] leading-5 text-muted">
          {refusedAsk ? <span className="font-semibold text-refused">✕ Refused: {fmtQor(refusedAsk)} QOR asked. </span> : null}
          {note}
        </p>
      )}
    </div>
  );
}
