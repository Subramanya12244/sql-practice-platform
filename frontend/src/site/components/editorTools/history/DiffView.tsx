/**
 * Line diff preview (snapshot → text now) for the History panel. Added and removed lines carry a text marker ("+" / "−") and a
 * screen-reader word, not colour alone; long unchanged runs are folded; at most MAX_ROWS rows are drawn.
 */
import { useMemo } from "react";
import { foldContext, type DiffResult } from "../../../lib/snapshots/diff";

const MAX_ROWS = 400;

export function DiffView({ diff, label }: { diff: DiffResult; label: string }) {
  const rows = useMemo(() => foldContext(diff.lines, 3), [diff]);
  if (diff.same) return <p className="px-1 py-2 text-xs text-ink-muted">This snapshot is the same as your text now.</p>;
  const shown = rows.slice(0, MAX_ROWS);
  return (
    <div className="min-w-0">
      <div role="table" aria-label={label} className="max-h-64 overflow-auto rounded border border-surface-border font-mono text-xs" data-testid="history-diff">
        <div role="rowgroup">
          {shown.map((r, i) => {
            if (r.kind === "fold") {
              return (
                <div role="row" key={`f${i}`} className="bg-surface-overlay/60 px-2 py-0.5 text-ink-faint">
                  <span role="cell">{r.count} unchanged line{r.count === 1 ? "" : "s"}</span>
                </div>
              );
            }
            const tone = r.kind === "add" ? "bg-success-dim" : r.kind === "del" ? "bg-danger-dim" : "";
            const mark = r.kind === "add" ? "+" : r.kind === "del" ? "−" : " ";
            return (
              <div role="row" key={i} data-kind={r.kind} className={`flex min-w-max gap-2 px-2 ${tone}`}>
                <span role="cell" className="w-8 shrink-0 select-none text-right tabular-nums text-ink-faint">{r.oldNo ?? ""}</span>
                <span role="cell" className="w-8 shrink-0 select-none text-right tabular-nums text-ink-faint">{r.newNo ?? ""}</span>
                <span role="cell" aria-hidden className={`w-3 shrink-0 select-none font-semibold ${r.kind === "add" ? "text-success" : r.kind === "del" ? "text-danger" : "text-ink-faint"}`}>{mark}</span>
                <span role="cell" className="whitespace-pre text-ink">
                  {r.kind !== "same" && <span className="sr-only">{r.kind === "add" ? "Added: " : "Removed: "}</span>}
                  {r.text || " "}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      {rows.length > MAX_ROWS && <p className="mt-1 text-xs text-ink-muted">Showing the first {MAX_ROWS} rows of {rows.length}.</p>}
    </div>
  );
}
