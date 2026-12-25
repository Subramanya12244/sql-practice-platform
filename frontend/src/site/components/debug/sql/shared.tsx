/**
 * Small building blocks of the SQL Debug Studio panels: a bounded relation table that can mark rows (frame, partition,
 * NULL-extended) in text as well as colour, label badges, proportional bars and section headings. Colours come from theme
 * tokens only, so custom themes and light/dark both work; every mark has a text equivalent (no colour-only or hover-only facts).
 */
import type { KeyboardEvent, ReactNode } from "react";
import { Null } from "../../ledger/Null";
import { PREVIEW_ROWS, type DebugRelation, type DebugUnit } from "../../../lib/debug/types";
import { cellText } from "../../../lib/debug/sqlVisual";

export const subtle = "text-xs text-ink-muted";
export const eyebrow = "mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-faint";
export const num = (n: number | null | undefined) => (n === null || n === undefined ? "?" : n.toLocaleString("en-US"));
export const plural = (n: number, noun: string) => `${n.toLocaleString("en-US")} ${noun}${n === 1 ? "" : "s"}`;

export const LABEL_TEXT: Record<DebugUnit["label"], string> = { executed: "executed", derived: "derived", illustrative: "illustrative" };
export const LABEL_HELP: Record<DebugUnit["label"], string> = {
  executed: "Rows from a real query rebuilt from your text",
  derived: "Computed from checkpoints that ran",
  illustrative: "Not run: shows the structure only",
};
const LABEL_CLASS: Record<DebugUnit["label"], string> = {
  executed: "border-success/50 text-success",
  derived: "border-accent/50 text-accent",
  illustrative: "border-[color:var(--color-border-strong)] text-ink-muted",
};

export function LabelBadge({ label }: { label: DebugUnit["label"] }) {
  return <span title={LABEL_HELP[label]} className={`rounded border px-1 text-[10px] uppercase leading-4 tracking-wide ${LABEL_CLASS[label]}`}>{LABEL_TEXT[label]}</span>;
}

/** One cell: NULL as the ledger's NULL glyph inside a muted chip, long values cut with the full text in a title. */
export function Cell({ v }: { v: unknown }) {
  if (v === null || v === undefined) return <span className="inline-flex items-center rounded bg-surface-overlay px-1 italic text-ink-muted"><Null /></span>;
  const { text, full } = cellText(v);
  return full ? <span title={full}>{text}</span> : <>{text}</>;
}

/** A thin proportional bar (0..1) on a token track. Purely visual: the numbers are always written next to it. */
export function Bar({ frac, tone = "accent", label }: { frac: number | null; tone?: "accent" | "success" | "warning" | "danger" | "muted"; label?: string }) {
  const fill = { accent: "bg-accent", success: "bg-success", warning: "bg-warn", danger: "bg-danger/70", muted: "bg-ink-faint" }[tone];
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-surface-overlay" aria-hidden title={label}>
      {frac !== null && <span className={`block h-full rounded-full ${fill}`} style={{ width: `${Math.max(frac > 0 ? 2 : 0, Math.min(1, frac) * 100)}%` }} />}
    </span>
  );
}

/** A stacked bar of named segments with a legend in text (count and share). */
export function StackBar({ parts, label }: { parts: { key: string; label: string; value: number; tone: "success" | "warning" | "danger" | "muted" | "accent" }[]; label: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const fill = { accent: "bg-accent", success: "bg-success", warning: "bg-warn", danger: "bg-danger/70", muted: "bg-ink-faint" };
  return (
    <figure className="space-y-1.5">
      <div className="flex h-3 w-full overflow-hidden rounded bg-surface-overlay" aria-hidden>
        {total > 0 && parts.map((p) => p.value > 0 && <span key={p.key} className={`${fill[p.tone]} h-full`} style={{ width: `${(p.value / total) * 100}%` }} />)}
      </div>
      <figcaption className="sr-only">{label}</figcaption>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink" aria-label={label}>
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-1.5">
            <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-sm ${fill[p.tone]}`} aria-hidden />
            <span>{p.label}</span>
            <span className="font-mono tabular-nums font-semibold">{num(p.value)}</span>
            {total > 0 && <span className="tabular-nums text-ink-faint">({Math.round((p.value / total) * 100)}%)</span>}
          </li>
        ))}
      </ul>
    </figure>
  );
}

export function Section({ title, children, testId, aside }: { title: string; children: ReactNode; testId?: string; aside?: ReactNode }) {
  return (
    <section data-testid={testId} className="min-w-0">
      <div className="flex items-baseline justify-between gap-2"><h4 className={eyebrow}>{title}</h4>{aside}</div>
      {children}
    </section>
  );
}

export function Callout({ tone, title, children, role }: { tone: "warning" | "info" | "danger"; title: string; children: ReactNode; role?: "alert" | "note" }) {
  const cls = tone === "warning" ? "border-warn/60 bg-warn/10" : tone === "danger" ? "border-danger/50 bg-danger/10" : "border-surface-border bg-surface-overlay";
  return (
    <div role={role} className={`rounded-control border px-3 py-2 text-xs text-ink ${cls}`}>
      <p className="font-semibold">{title}</p>
      <div className="mt-0.5 space-y-1 text-ink">{children}</div>
    </div>
  );
}

export interface RowMark {
  /** Short text shown in the row's marker cell (read by screen readers too). */
  text: string;
  tone: "selected" | "frame" | "partition" | "peer" | "nullext" | "target";
}

const MARK_ROW: Record<RowMark["tone"], string> = {
  selected: "bg-accent/20 shadow-[inset_3px_0_0_rgb(var(--color-accent))]",
  frame: "bg-accent/10",
  target: "bg-accent/10",
  peer: "bg-accent/10",
  partition: "bg-surface-overlay",
  nullext: "bg-warn/10",
};

/**
 * A bounded relation preview (at most PREVIEW_ROWS rows). Optional `marks` add a leading marker column; `onSelect` makes rows
 * selectable (a radio-like button per row, so keyboard and touch users can pick one). Column types are small muted labels.
 */
export function DataTable({ rel, caption, marks, onSelect, selected, nullCols, testId }: {
  rel: DebugRelation; caption: string; marks?: (RowMark | null)[]; onSelect?(row: number): void; selected?: number | null;
  /** Per row, the column range to tint as NULL-extended. */
  nullCols?: ([number, number] | null)[]; testId?: string;
}) {
  const rows = rel.rows.slice(0, PREVIEW_ROWS);
  const count = rel.rowCount === null ? "an unknown number of rows" : `${rel.exact ? "" : "about "}${plural(rel.rowCount, "row")}`;
  const showMarks = Boolean(marks || onSelect);
  const onKey = (e: KeyboardEvent<HTMLTableSectionElement>) => {
    if (!onSelect || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    const btns = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-row]")];
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    btns[Math.max(0, Math.min(btns.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]?.focus();
  };
  return (
    <div className="min-w-0" data-testid={testId}>
      {/* Focusable so keyboard users can scroll a wide or long preview (axe scrollable-region-focusable). */}
      <div tabIndex={0} role="region" aria-label={caption} className="max-h-72 overflow-auto rounded-control border border-surface-border focus-visible:outline-2 focus-visible:outline-offset-1">
        <table className="w-full border-collapse text-left font-mono text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 z-[1] bg-surface-overlay">
            <tr>
              {showMarks && <th scope="col" className="border-b border-surface-border px-2 py-1 font-sans text-[10px] font-semibold uppercase tracking-wide text-ink-faint">{onSelect ? "Row" : "Mark"}</th>}
              {rel.columns.map((c, i) => (
                <th key={i} scope="col" className="whitespace-nowrap border-b border-surface-border px-2 py-1 font-semibold text-ink">
                  {c.name}{c.type && <span className="ml-1 font-sans text-[10px] font-normal text-ink-faint">{c.type}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody onKeyDown={onKey}>
            {rows.map((r, i) => {
              const m = marks?.[i] ?? null;
              const nc = nullCols?.[i] ?? null;
              return (
                <tr key={i} data-mark={m?.tone} className={m ? MARK_ROW[m.tone] : "odd:bg-surface-overlay/40"}>
                  {showMarks && (
                    <td className="whitespace-nowrap border-b border-surface-border/60 px-1 py-0 font-sans">
                      {onSelect ? (
                        <button type="button" data-row={i} aria-pressed={selected === i} onClick={() => onSelect(i)}
                          aria-label={`Select row ${i + 1}${m ? ` (${m.text})` : ""}`}
                          className="inline-flex min-h-[32px] min-w-[44px] items-center gap-1 rounded px-1.5 text-[11px] text-ink-muted hover:bg-hover/10 hover:text-ink focus-visible:outline-2 [@media(pointer:coarse)]:min-h-[44px]">
                          <span className="tabular-nums">{i + 1}</span>{m && <span className="font-medium text-ink">{m.text}</span>}
                        </button>
                      ) : m ? <span className="px-1 text-[11px] font-medium text-ink">{m.text}</span> : null}
                    </td>
                  )}
                  {rel.columns.map((_, j) => (
                    <td key={j} className={`max-w-[16rem] truncate whitespace-nowrap border-b border-surface-border/60 px-2 py-0.5 text-ink ${nc && j >= nc[0] && j < nc[1] ? "bg-warn/15" : ""}`}><Cell v={r[j]} /></td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={`mt-1 tabular-nums ${subtle}`}>{count}{rel.truncated || rows.length < (rel.rowCount ?? rows.length) ? ` · showing the first ${rows.length}` : ""}</p>
    </div>
  );
}
