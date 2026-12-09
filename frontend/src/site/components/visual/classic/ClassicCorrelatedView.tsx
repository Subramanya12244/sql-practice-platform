/**
 * A correlated subquery, per outer row: for each sampled outer row, the values its outer references took, what the subquery returned
 * for that row and whether the row was kept. This is SQL's logical evaluation (the subquery's value depends on the row); PostgreSQL may
 * cache, rewrite or batch it, which the Database plan shows as a SubPlan's loops. Rows come from C's capture; nothing is invented here.
 */
import type { CorrelatedModel } from "../../../lib/visual/classic/viewModel";
import { SourceChip } from "./SourceChip";

const LONG = /^-?\d+\.\d{3,}$/;
function cell(v: unknown): { text: string; exact?: string } {
  if (v === null || v === undefined) return { text: "∅" };
  const s = String(v);
  if ((typeof v === "number" && !Number.isInteger(v)) || (typeof v === "string" && LONG.test(s))) {
    const n = Number(s);
    if (Number.isFinite(n) && LONG.test(s)) return { text: n.toFixed(2), exact: s };
  }
  return { text: s };
}
function Cell({ v }: { v: unknown }) {
  const c = cell(v);
  return <span title={c.exact ? `exact: ${c.exact}` : undefined} className={c.text === "∅" ? "vizc-null" : undefined}>{c.text}</span>;
}

export function ClassicCorrelatedView({ model }: { model: CorrelatedModel | null }) {
  if (!model) {
    return <p className="text-xs text-ink-muted" data-testid="classic-correlated-none">This subquery reads a column of the outer query, so its value is worked out for each outer row. The per-row values were not captured for this query.</p>;
  }
  const rounded = model.rows.some((r) => [...r.bindings.map((b) => b.value), ...r.inner.rows.flat()].some((v) => cell(v).exact));
  const verdicts = model.rows.some((r) => r.verdict);
  return (
    <figure className="cx-corr min-w-0" data-testid="classic-correlated">
      <figcaption className="mb-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
        <strong className="text-ink">Per outer row</strong>
        <span>For each outer row, the subquery is evaluated with that row's {model.outerRefs.join(", ")}. {model.selection}.</span>
        <SourceChip source={model.source} note="Logical evaluation: PostgreSQL may compute it differently (see the plan's loops)." />
      </figcaption>
      <p className="mb-1 truncate font-mono text-[11px] text-ink-faint" title={model.subquery}>{model.subquery}</p>
      <div className="vizc-scroll overflow-x-auto" tabIndex={0} role="region" aria-label="Subquery value for each outer row">
        <table className="cx-plan-table w-full font-mono text-xs">
          <thead>
            <tr>
              {model.outerRefs.map((r) => <th key={r} scope="col">{r} (outer)</th>)}
              <th scope="col">subquery result</th>
              {verdicts && <th scope="col">row kept?</th>}
            </tr>
          </thead>
          <tbody>
            {model.rows.map((r, i) => (
              <tr key={i}>
                {r.bindings.map((b) => <td key={b.ref}><Cell v={b.value} /></td>)}
                <td>
                  {r.error ? <span className="text-danger">{r.error}</span>
                    : r.inner.rows.length === 0 ? <span className="text-ink-muted">no rows</span>
                      : r.inner.rows.length === 1 && r.inner.columns.length === 1 ? <Cell v={r.inner.rows[0][0]} />
                        : <span>{r.inner.total ?? r.inner.rows.length} row{(r.inner.total ?? r.inner.rows.length) === 1 ? "" : "s"}: {r.inner.rows.slice(0, 3).map((row, k) => <span key={k}>{k > 0 && "; "}{row.map((v, j) => <span key={j}>{j > 0 && ", "}<Cell v={v} /></span>)}</span>)}</span>}
                </td>
                {verdicts && <td>{r.verdict === "true" ? "kept (TRUE)" : r.verdict === "false" ? "removed (FALSE)" : r.verdict === "null" ? "removed (NULL)" : ""}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rounded && <p className="mt-1 text-xs text-ink-faint">Long decimals are shown rounded to 2 places; hover a value for the exact one.</p>}
    </figure>
  );
}
