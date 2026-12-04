import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Lightbulb, ShieldCheck } from "lucide-react";
import { Markdown } from "./Markdown";
import { recordHint, useProgress } from "../lib/progress";
import type { Question } from "../types";
import type { NoteMeta } from "../lib/learning";
import { HelpTooltip } from "../help/HelpTooltip";
import { HINT_STAGE_NAMES } from "../lib/learning/contract";
import { HELPED_MIN_LEVEL, SOLUTION_LEVEL, levelsAvailable, nextLevelAfter, stageLabel, stageSpoken, spokenText, stageOfLevel, stagedHints } from "../lib/learning/hintStages";
import { solutionSkeleton } from "../workspace/sources/hintMap";
import { sqlQuestionToExercise } from "../workspace/sources/sql";
import { enrichExercise } from "../workspace/sources/enrichment";

export { solutionSkeleton };

/** Break approach text into separate hints: numbered/bulleted items, else sentences. */
export function approachSteps(approach: string): string[] {
  const items = approach.split("\n").map((l) => l.trim()).filter((l) => /^(\d+[.)]|[-*•])\s+/.test(l)).map((l) => l.replace(/^(\d+[.)]|[-*•])\s+/, ""));
  if (items.length >= 2) return items;
  return approach.replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[A-Z`])/).map((s) => s.trim()).filter(Boolean);
}

/** The five ladder levels with their stage (HintStage) names. Kept for callers that list the levels. */
export const LEVELS = [
  { n: 1, label: HINT_STAGE_NAMES[1], desc: "Which ideas this question needs" },
  { n: 2, label: HINT_STAGE_NAMES[2], desc: "Where to start" },
  { n: 3, label: HINT_STAGE_NAMES[3], desc: "The shape of an answer, with blanks" },
  { n: 4, label: "Common pitfalls", desc: "Where this goes wrong (still part of stage 3)" },
  { n: 5, label: HINT_STAGE_NAMES[4], desc: "The reference answer and why it works" },
] as const;

/**
 * Legacy help ladder: a thin view over the shared stage model (lib/learning/hintStages.ts), so the SQL question page and the tutor
 * page show the same content at the same level as the workspace. Nothing opens automatically; each reveal is recorded (the progress
 * store, plus a hint event), and using level 2 or more before solving marks the solve as assisted. The solution is not in the page
 * until the learner asks for it, and asks twice when the tutor setting says so.
 */
export function HintLadder({ q, notes = [] }: { q: Question; notes?: NoteMeta[] }) {
  const progress = useProgress();
  const saved = progress.questions[q.number];
  const settings = progress.tutor ?? { maxLevel: 5, confirmSolution: true };
  const [level, setLevel] = useState(0);
  const base = useMemo(() => sqlQuestionToExercise(q), [q]);
  // Authored enrichment (stages written by hand) layers on by id, like in the workspace. Until it loads the base ladder is used.
  const [ex, setEx] = useState(base);
  useEffect(() => {
    let alive = true;
    setEx(base);
    enrichExercise(base).then((e) => { if (alive) setEx(e); }, () => undefined);
    return () => { alive = false; };
  }, [base]);
  const ladder = useMemo(() => stagedHints(ex), [ex]);
  const available = useMemo(() => levelsAvailable(ex).filter((l) => l <= settings.maxLevel), [ex, settings.maxLevel]);
  const used = Math.max(level, saved?.hintLevel ?? 0);
  const next = nextLevelAfter(available, level);

  const solved = !!saved?.solvedAt;
  // Polite live region: empty on mount, set only when the learner reveals a stage (the visible list itself is not a live region).
  const [announce, setAnnounce] = useState("");

  const open = (n: number) => {
    // Once solved, nothing is at stake: the store ignores help opened after a solve (progress.recordHint), so the text says so.
    const warning = solved ? "Show the complete solution? You already solved this, so it changes nothing you earned." : "Show the complete solution? This question will count as solved with assistance.";
    if (n === SOLUTION_LEVEL && settings.confirmSolution && !confirm(warning)) return;
    setLevel(n);
    recordHint(q.number, n, stageOfLevel(n)); // the store keeps the level; the hint event it writes carries the stage
    const h = ladder.find((x) => x.level === n);
    setAnnounce(n === SOLUTION_LEVEL || !h ? `${stageSpoken(n)}: the solution and its explanation are now shown.` : `${stageSpoken(n)}: ${spokenText(h.text)}`);
  };
  const solvedIndependently = saved?.solvedAt && !saved.assisted && saved.practiced;
  const shown = ladder.filter((h) => h.level <= level);
  const nextHint = next === null ? null : ladder.find((h) => h.level === next);

  return (
    <div data-help="hint-ladder" className="rounded-card border border-surface-border bg-surface-raised p-4">
      <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
        <Lightbulb className="h-4 w-4 text-warn" aria-hidden /> Help, one stage at a time <HelpTooltip id="hint-levels" label="How do the hint stages work?" />
        <span className="text-xs font-normal text-ink-faint">(highest used: {used}/5{used > 0 ? `, stage ${stageOfLevel(used)} of 4` : ""})</span>
      </p>
      <p className="mt-1 text-xs text-ink-muted">
        Nothing opens until you ask. {solved ? "You have already solved this, so looking now changes nothing you earned." : <>From the approach stage on (level {HELPED_MIN_LEVEL}), a later solve counts as <em>assisted</em>.</>} {solvedIndependently && <span className="inline-flex items-center gap-1 text-success"><ShieldCheck className="h-3.5 w-3.5" aria-hidden /> You solved this independently.</span>}
      </p>
      <p data-testid="hint-announcer" role="status" aria-live="polite" aria-atomic="true" className="sr-only">{announce}</p>
      <ol className="mt-3 space-y-4 text-sm">
        {shown.map((h) => (
          <li key={h.level} data-stage={h.stage} data-level={h.level}>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-faint">{stageLabel(h.level)} (level {h.level})</p>
            {h.kind === "text" ? (
              <Markdown source={h.text} className="mt-1 text-ink-muted" />
            ) : (
              <>
                <Markdown source={"```sql\n" + h.text + "\n```"} className="mt-1" />
                <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-ink-faint">Why it works</p>
                {h.explanation ? <Markdown source={h.explanation} className="mt-1" /> : <p className="mt-1 text-ink-muted">No written explanation is attached to this question.</p>}
              </>
            )}
            {h.level === 1 && notes.length > 0 && (
              <ul className="mt-1 space-y-0.5">
                {notes.map((n) => <li key={n.slug}><Link to={`/notes/${n.slug}`} className="text-ink hover:underline">{n.title}</Link> — <span className="text-ink-muted">{n.description}</span></li>)}
              </ul>
            )}
          </li>
        ))}
      </ol>
      {next !== null ? (
        <button type="button" onClick={() => open(next)} className="mt-3 rounded border border-surface-border px-3 py-1.5 text-sm text-ink-muted hover:text-ink">
          {`Show level ${next}: ${next === SOLUTION_LEVEL ? "solution and explanation" : (nextHint?.kind === "text" ? `${HINT_STAGE_NAMES[nextHint.stage].toLowerCase()}${nextHint.level === 4 ? " (pitfalls)" : ""}` : "")}`}
        </button>
      ) : (
        level < SOLUTION_LEVEL && settings.maxLevel < SOLUTION_LEVEL && <p className="mt-3 text-xs text-ink-faint">Your tutor settings stop at level {settings.maxLevel}. Change them on the AI tutor page.</p>
      )}
    </div>
  );
}
