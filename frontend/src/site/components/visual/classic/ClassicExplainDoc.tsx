/**
 * E's explanation document (sections A to G) for the visualized query. E owns the words (lib/visual/classic/explain); this only renders
 * them: one section per letter, every item with its source label, SQL in backticks shown as code, and items that point at a stage or a
 * range of the query act as links (seek the playback, highlight the text in the editor).
 */
import type { ExplainDoc, ExplainItem } from "../../../lib/visual/classic/explain";
import { SourceChip } from "./SourceChip";

function Text({ text }: { text: string }) {
  return <>{text.split(/(`[^`]+`)/).map((part, i) => (part.startsWith("`") && part.endsWith("`") && part.length > 1 ? <code key={i} className="font-mono text-ink">{part.slice(1, -1)}</code> : <span key={i}>{part}</span>))}</>;
}

export function ClassicExplainDoc({ doc, stageIndex, onStage, onRange }: {
  doc: ExplainDoc;
  /** Stage id to playback index. */
  stageIndex: (id: string) => number;
  onStage: (i: number) => void;
  onRange: (r: [number, number]) => void;
}) {
  const act = (it: ExplainItem) => {
    const st = it.refs.find((r) => r.stageId && stageIndex(r.stageId) >= 0);
    const rg = it.refs.find((r) => r.range);
    if (!st && !rg) return undefined;
    return () => { if (st?.stageId) onStage(stageIndex(st.stageId)); if (rg?.range) onRange([rg.range.start, rg.range.end]); };
  };
  return (
    <section className="cx-doc space-y-2 text-sm" data-testid="classic-explain-doc" aria-label="Explanation of the whole query">
      {doc.sections.map((s) => (
        <details key={s.id} className="cx-doc-sec" open={s.id === "C" || s.id === "D"}>
          <summary className="flex items-baseline gap-2">
            <span className="font-mono text-xs text-ink-faint">{s.id}</span>
            <span className="font-semibold text-ink">{s.title}</span>
            {s.status !== "complete" && <span className="text-[10px] uppercase tracking-wider text-ink-muted">{s.status}</span>}
          </summary>
          {s.status === "unavailable" ? <p className="mt-1 text-xs text-ink-muted">{s.reason ?? "Nothing to show for this query."}</p> : (
            <ul className="mt-1 space-y-1">
              {s.items.map((it) => {
                const onClick = act(it);
                const body = (
                  <>
                    <Text text={it.text} />
                    {it.quote && <q className="ml-1 italic text-ink-muted">{it.quote}</q>}
                  </>
                );
                return (
                  <li key={it.id} className="cx-doc-item flex items-start gap-2" data-depth={it.depth ?? 0} data-tone={it.tone}>
                    <SourceChip source={it.label} className="mt-0.5 shrink-0" />
                    {onClick ? <button type="button" className="cx-doc-link text-left text-ink" onClick={onClick}>{body}</button> : <span className="text-ink">{body}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </details>
      ))}
    </section>
  );
}
