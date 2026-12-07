import { useMemo } from "react";
import { Link } from "react-router-dom";
import { HeatBar, RowCount } from "../ledger";
import { LEARN_PATHS, hoursLabel, pathModel, type PathModel } from "../../lib/learnPaths";
import type { PathContext } from "../../lib/learnPaths";
import { SectionShell } from "./SectionShell";
import "./learn.css";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * The progress sentence for a path: the lessons completed, with the learner's graded practice beside it when there is some, or
 * that nothing is started. Never a blended estimate.
 */
export function pathProgressLabel(m: PathModel): string {
  const practice = m.practice && m.practice.value > 0 ? `Practice: ${m.practice.value} ${m.practice.label.startsWith("question") ? "solved" : "passed"}` : "";
  if (m.done > 0) return `${m.done} of ${plural(m.lessons, "lesson")} completed${practice ? ` · ${practice}` : ""}`;
  if (!m.started) return "Not started";
  // Started by practice alone, or by a lesson/note that is not complete yet.
  const lessonsStarted = m.next?.resume && m.next.kind !== "project";
  if (practice && !lessonsStarted) return `Lessons: not started. ${practice}.`;
  return `Started, no lesson completed yet${practice ? ` · ${practice}` : ""}`;
}

/**
 * One path as an entry in the index. The margin holds its real size (the number of lessons), the middle column is the serif
 * title and the promise, the right column is the learner's reading: a heat bar, the sentence, the next lesson. The title link
 * stretches over the whole entry, so the entry is one target.
 */
export function PathEntry({ m }: { m: PathModel }) {
  const { def } = m;
  return (
    <article className="ln-path">
      <div>
        <p className="ln-path__fig">{m.lessons}</p>
        <p className="ln-key mt-1">lessons</p>
        <p className="ln-key">{hoursLabel(m.minutes)} planned</p>
      </div>
      <div className="min-w-0">
        {m.levelLabel && <p className="ln-key">{def.subject} · {m.levelLabel}</p>}
        <h3 className="ln-path__title mt-1"><Link to={`/learn/path/${def.id}`}>{def.title}</Link></h3>
        <p className="mt-3 max-w-xl text-[0.9375rem] leading-relaxed text-ink-muted">{def.tagline}</p>
        {def.branch && <p className="mt-2 font-mono text-xs text-ink-faint">Builds on the {m.core?.total}-day common core.</p>}
      </div>
      <div className="min-w-0 self-end">
        <HeatBar value={m.done} max={m.lessons || 1} label={`${def.title}: ${pathProgressLabel(m)}`} />
        <p className="mt-2 font-mono text-xs text-ink-muted">{pathProgressLabel(m)}</p>
        {m.next && <p className="mt-1 truncate text-xs text-ink-faint">Next: <span className="text-ink">{m.next.title}</span>{m.next.detail ? ` (${m.next.detail})` : ""}</p>}
        <p className="ln-path__go mt-3 text-sm">View path <span aria-hidden="true">→</span></p>
      </div>
    </article>
  );
}

export function PathCards({ ctx }: { ctx: PathContext }) {
  const models = useMemo(() => LEARN_PATHS.map((def) => pathModel(def, ctx)), [ctx]);
  return (
    <SectionShell id="paths-heading" title="Learning paths" help="hub-paths" eyebrow={{ table: "paths", column: "lessons", type: "int" }}
      note="Each path is a fixed order of real lessons with its own notes, practice and a final project.">
      <ul className="ln-rows">
        {models.map((m) => <li key={m.def.id} data-path={m.def.id}><PathEntry m={m} /></li>)}
      </ul>
      <RowCount className="mt-3" count={models.length} noun="path" />
    </SectionShell>
  );
}
