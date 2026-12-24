/**
 * How SQL defines it | How PostgreSQL ran it (S8, formerly Learning | Database plan). A radio group: Learning is the logical, step-by-step view; Database plan is PostgreSQL's physical
 * plan (the former "Execution plan" tab, which stays as a tab with its test ids). Arrow keys move between the two, as in any radio group.
 */
import { useRef, type KeyboardEvent } from "react";

export type VizMode = "learning" | "plan";
const MODES: { id: VizMode; label: string; title: string }[] = [
  { id: "learning", label: "How SQL defines it", title: "The query in SQL's logical order, step by step, with real rows from this browser's database." },
  { id: "plan", label: "How PostgreSQL ran it", title: "How PostgreSQL chose to run it (EXPLAIN): the physical plan, estimates unless you run EXPLAIN ANALYZE. The planner may reorder joins, push filters down and skip unused CTEs." },
];

export function ClassicModeSwitch({ mode, onChange }: { mode: VizMode; onChange: (m: VizMode) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const next = mode === "learning" ? 1 : 0;
    onChange(MODES[next].id);
    refs.current[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-label="Visualizer mode" className="cx-mode" onKeyDown={onKey}>
      {MODES.map((m, i) => (
        <button key={m.id} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={mode === m.id} tabIndex={mode === m.id ? 0 : -1}
          title={m.title} onClick={() => onChange(m.id)} className="cx-mode-opt text-xs font-semibold">
          {m.label}
        </button>
      ))}
    </div>
  );
}
