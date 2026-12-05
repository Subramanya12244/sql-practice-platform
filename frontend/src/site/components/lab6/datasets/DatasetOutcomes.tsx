import type { DatasetOutcome } from "../../../lib/lab/contract";
import { Null, RowCount } from "../../ledger";
import { CANONICAL_RULES } from "../../../lib/lab/contract";
import { LedgerTable } from "./LedgerTable";

/** Split a select list on top-level commas (ignores commas inside brackets and quotes). */
function topLevelItems(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = "";
  let cur = "";
  for (const ch of list) {
    if (quote) {
      if (ch === quote) quote = "";
    } else if (ch === "'" || ch === '"') quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "," && depth === 0) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/**
 * Column headers for a documented answer (answers are stored as bare cells). Taken from the reference SQL's outer select list:
 * `AS alias`, or a plain column `t.col`. Anything else is labelled by position, never guessed.
 */
export function answerColumns(sql: string, width: number): string[] {
  const m = /^\s*(?:WITH\b[\s\S]*?\)\s*)?SELECT\s+(?:DISTINCT\s+)?([\s\S]*?)\s+FROM\s/i.exec(sql);
  const items = m ? topLevelItems(m[1]) : [];
  return Array.from({ length: width }, (_, i) => {
    const item = items.length === width ? items[i] : "";
    const alias = /\bAS\s+("?)([A-Za-z_][A-Za-z0-9_]*)\1\s*$/i.exec(item);
    if (alias) return alias[2];
    const col = /^(?:[A-Za-z_][A-Za-z0-9_]*\.)?([A-Za-z_][A-Za-z0-9_]*)$/.exec(item);
    if (col) return col[1];
    return `column ${i + 1}`;
  });
}

/** The documented outcomes: the business question, the reference SQL and the answer it returns. */
export function DatasetOutcomes({ outcomes }: { outcomes: DatasetOutcome[] }) {
  return (
    <>
      <ol className="grid grid-cols-1 gap-8">
        {outcomes.map((o, n) => {
          const width = o.answer[0]?.length ?? 0;
          const cols = answerColumns(o.sql, width);
          return (
            <li key={o.id} className="rule-row pt-4" data-testid="dataset-outcome">
              <h3 className="font-display text-base font-bold text-ink"><span className="font-mono text-sm font-normal text-ink-faint">{n + 1}. </span>{o.question}</h3>
              <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <div className="min-w-0">
                  <p className="text-xs text-ink-muted">Reference SQL</p>
                  <pre className="mt-1 max-w-full whitespace-pre-wrap break-words border-l-2 border-[color:var(--color-border-strong)] bg-surface-raised py-2 pl-3 pr-2 font-mono text-xs leading-relaxed text-ink"><code>{o.sql}</code></pre>
                </div>
                <div className="min-w-0">
                  <LedgerTable
                    label={`Answer: ${o.question}`}
                    caption="Answer"
                    columns={cols.map((c, i) => ({ key: `${i}-${c}`, label: c, numeric: o.answer.every((r) => /^-?\d+(\.\d+)?$/.test(r[i] ?? "")) }))}
                    rows={o.answer.map((r) => r.map((v) => (v === CANONICAL_RULES.nullToken ? <Null /> : v)))}
                  />
                  <RowCount className="mt-2" count={o.answer.length} />
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <RowCount className="mt-4" count={outcomes.length} noun="outcome" />
    </>
  );
}
