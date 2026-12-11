/**
 * Small presentational pieces shared by the Knowledge Library widgets (D2). Pure props in, markup out; every coloured state also
 * carries a glyph and a word so nothing depends on colour alone.
 */
import type { ReactNode } from "react";
import type { SimRow, Tone } from "../../../lib/klib/widgets/core";

export type { Tone };
const GLYPH: Record<Tone, string> = { ok: "✓", bad: "✕", warn: "!", info: "•", muted: "–" };

export function Tag({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className="klw-tag" data-tone={tone}><span aria-hidden="true">{GLYPH[tone]}</span>{children}</span>;
}

/** `status` words are shown in the last column, e.g. "matched", "rejected: amount < 0". */
export type TableRow = SimRow;

const show = (v: string | number | boolean | null) => (v === null ? "NULL" : typeof v === "boolean" ? String(v) : String(v));

export function DataTable({ caption, columns, rows, statusLabel = "Status", empty = "(no rows)" }: { caption: ReactNode; columns: string[]; rows: TableRow[]; statusLabel?: string; empty?: string }) {
  const hasStatus = rows.some((r) => r.status);
  return (
    <div className="klw-tablewrap">
      <table className="klw-table">
        <caption>{caption}</caption>
        <thead><tr>{columns.map((c, i) => <th key={i} scope="col">{c}</th>)}{hasStatus ? <th scope="col">{statusLabel}</th> : null}</tr></thead>
        <tbody>
          {rows.length === 0 ? <tr><td colSpan={columns.length + (hasStatus ? 1 : 0)} className="is-null">{empty}</td></tr> : rows.map((r, i) => (
            <tr key={i} data-tone={r.dim ? undefined : r.tone} className={[r.active ? "is-active" : "", r.dim ? "is-dim" : ""].join(" ").trim() || undefined} aria-current={r.active ? "true" : undefined}>
              {r.cells.map((c, j) => <td key={j} className={[c === null ? "is-null" : "", r.hot?.includes(j) ? "is-hot" : ""].join(" ").trim() || undefined}>{show(c)}</td>)}
              {hasStatus ? <td className="klw-st">{r.active ? <span className="klw-sr">current row: </span> : null}{r.tone && !r.dim ? <span aria-hidden="true">{GLYPH[r.tone]} </span> : null}{r.status ?? ""}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Code with line numbers; `active` lines (1-based) are highlighted and announced as current. */
export function CodeBlock({ code, active = [], label }: { code: string; active?: number[]; label: string }) {
  const lines = code.split("\n");
  return (
    <pre className="klw-code" aria-label={label}>
      {lines.map((l, i) => {
        const on = active.includes(i + 1);
        return <span key={i} className={on ? "is-on" : undefined}><span className="ln" aria-hidden="true">{i + 1}</span>{on ? <span className="klw-sr">current line: </span> : null}{l || " "}</span>;
      })}
    </pre>
  );
}

/** A horizontal ordered list of stages; `on` is the current one, earlier ones are done. */
export function Strip({ items, on, label }: { items: string[]; on: number; label: string }) {
  return (
    <ol className="klw-strip" aria-label={label}>
      {items.map((s, i) => <li key={s} className={i === on ? "is-on" : i < on ? "is-done" : undefined} aria-current={i === on ? "step" : undefined}>{s}</li>)}
    </ol>
  );
}

export function KV({ items }: { items: [string, ReactNode][] }) {
  return <dl className="klw-kv">{items.map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

// ── Sequence diagram ────────────────────────────────────────────────────
export interface SeqMessage { from: string; to: string; label: string; tone?: Tone; dashed?: boolean }

/**
 * Actors as columns with lifelines, messages as numbered arrows top to bottom. Messages up to `current` are drawn (the current
 * one emphasised), later ones are not drawn yet. The step text carries the same information for screen readers.
 */
export function SeqDiagram({ actors, messages, current, title }: { actors: { id: string; label: string }[]; messages: SeqMessage[]; current: number; title: string }) {
  const W = 680, colW = W / actors.length, top = 40, rowH = 30;
  const H = top + Math.max(1, messages.length) * rowH + 14;
  const x = (id: string) => (actors.findIndex((a) => a.id === id) + 0.5) * colW;
  return (
    <svg className="klw-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}. ${Math.min(current + 1, messages.length)} of ${messages.length} messages shown.`}>
      {actors.map((a) => (
        <g key={a.id}>
          <rect className="box" x={x(a.id) - colW / 2 + 6} y={4} width={colW - 12} height={26} rx={6} />
          <text x={x(a.id)} y={21} textAnchor="middle" fontSize={12} fontWeight={650}>{a.label}</text>
          <line className="line" x1={x(a.id)} x2={x(a.id)} y1={30} y2={H - 4} strokeDasharray="3 4" />
        </g>
      ))}
      {messages.map((m, i) => {
        if (i > current) return null;
        const on = i === current;
        const y = top + i * rowH + 14;
        const x1 = x(m.from), x2 = x(m.to);
        const cls = `arrow${on ? " is-on" : ""}`;
        const label = `${i + 1}. ${m.label}`;
        if (m.from === m.to) {
          return (
            <g key={i} data-tone={m.tone}>
              <path className={cls} d={`M${x1} ${y - 8} h18 v12 h-14`} strokeDasharray={m.dashed ? "5 4" : undefined} />
              <path className={`head${on ? " is-on" : ""}`} d={`M${x1 + 2} ${y + 4} l7 -4 v8 z`} />
              <text x={x1 + 24} y={y + 2} fontSize={11} className={on ? "is-on-text" : undefined}>{label}</text>
            </g>
          );
        }
        const dir = x2 > x1 ? 1 : -1;
        const mid = (x1 + x2) / 2;
        return (
          <g key={i}>
            <line className={cls} x1={x1} x2={x2 - dir * 7} y1={y} y2={y} strokeDasharray={m.dashed ? "5 4" : undefined} />
            <path className={`head${on ? " is-on" : ""}`} d={`M${x2} ${y} l${-dir * 9} -5 v10 z`} />
            <text x={mid} y={y - 5} textAnchor="middle" fontSize={11} className={on ? "is-on-text" : undefined}>{label}</text>
          </g>
        );
      })}
    </svg>
  );
}
