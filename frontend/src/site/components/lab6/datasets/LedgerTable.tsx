import type { ReactNode } from "react";
import type { Cell, ColumnType } from "../../../lib/lab/contract";
import { Null } from "../../ledger";

export interface LedgerColumn {
  key: string;
  label: ReactNode;
  /** Numbers and money align right and use tabular figures. */
  numeric?: boolean;
  /** Keep prose columns (descriptions) wrapping instead of one long line. */
  wrap?: boolean;
}

/**
 * A ruled table (no box inside a box): mono header with a heavy rule under it, hairlines between rows. The scroll wrapper is a
 * focusable, labelled region so a keyboard user can scroll a wide table without the page itself overflowing. `fit` sizes the table
 * to its columns (data previews) instead of the full width (dictionaries, whose description column wraps). `relative` makes the
 * region the containing block of any sr-only (absolutely positioned) text in a cell, so that text is clipped with the table instead
 * of widening the page.
 */
export function LedgerTable({ caption, columns, rows, label, testId, fit = false }: { caption: ReactNode; columns: LedgerColumn[]; rows: ReactNode[][]; label: string; testId?: string; fit?: boolean }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="relative max-w-full overflow-x-auto" data-testid={testId}>
      <table className={`${fit ? "min-w-[16rem]" : "w-full"} border-collapse text-left text-sm`}>
        <caption className="pb-2 text-left text-xs text-ink-muted">{caption}</caption>
        <thead>
          <tr className="border-b-2 border-[color:var(--color-border-strong)]">
            {columns.map((c) => (
              <th key={c.key} scope="col" className={`whitespace-nowrap px-3 py-1.5 font-mono text-xs font-medium text-ink-muted first:pl-0 ${c.numeric ? "text-right" : ""}`}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-surface-border">
              {r.map((v, j) => {
                const c = columns[j];
                return (
                  <td key={c?.key ?? j} className={`px-3 py-1.5 align-top first:pl-0 ${c?.wrap ? "min-w-[16rem] text-ink-muted" : "whitespace-nowrap"} ${c?.numeric ? "text-right font-mono tabular-nums" : ""}`}>{v}</td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A data cell as the canonical form shows it: NULL as the null glyph, everything else as its text. */
export function cellNode(v: Cell, type?: ColumnType): ReactNode {
  if (v === null) return <Null />;
  return type === "text" ? String(v) : <span className="font-mono">{String(v)}</span>;
}

export const isNumeric = (t: ColumnType) => t === "int" || t === "money";
