/**
 * One item of a revision session on /review. SQL re-solves inline with PracticePanel, Python inline with PythonWorkspace (the
 * components the practice pages use, no second runner). Daily items open the lesson and take a self-report.
 *
 * Writes go through the existing stores only: `reviewQuestion` / `reviewRef` (the schedule, once per item per session),
 * `recordPyAttempt` + `recordMistake` + `completeExercise` (a Python check, exactly as the practice page), `setMistakeUnderstood`.
 * Inside the runner a review scope (lib/revision.ts) is open for the item, so the checks made by the practice components
 * change the schedule once and are counted as reviews.
 */
import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, RotateCcw } from "lucide-react";
import { Markdown, InlineMarkdown } from "../Markdown";
import { Button, Difficulty, Skeleton } from "../ui";
import { SchemaEyebrow } from "../ledger";
import { loadQuestion } from "../../lib/data";
import { loadExercise, type PyExercise } from "../../lib/pyExercises";
import { recordPyAttempt, splitHints } from "../../lib/pyPractice";
import { classifyPyMistake, buildNotebook } from "../../lib/mistakes";
import { completeExercise, getProgress, recordMistake, reviewQuestion, reviewRef, reviewRefResult, setMistakeUnderstood } from "../../lib/progress";
import { readStats } from "../../lib/pyPractice";
import { advancedToday, beginReviewScope, claimReviewSchedule, endReviewScope, RULES } from "../../lib/revision";
import type { RevSession, SessionItem, SessionMeta } from "../../lib/revisionSession";
import type { Question } from "../../types";
import type { PythonTask } from "../../lib/tasks";

const PracticePanel = lazy(() => import("../PracticePanel"));
const PythonWorkspace = lazy(() => import("../PythonWorkspace").then((m) => ({ default: m.PythonWorkspace })));

export interface RunnerProps {
  item: SessionItem;
  session: RevSession;
  meta: SessionMeta;
  /** Record a result in the session. Returns true when it is the scheduled outcome (the first one for this item). */
  grade(ref: string, ok: boolean, o?: { answerShown?: boolean }): boolean;
  onUnderstood(ref: string): void;
  /** The schedule call dropped a correct pass because the item already passed today (R12): say so. */
  onNoChange?(ref: string): void;
  onNext(): void;
  /** Today's saved schedule for the item, to say when it comes back. */
  nextDue(ref: string): string | undefined;
}

/** The notebook record for an item, including older progress that has no stored entry yet. */
function seedFor(ref: string, meta: SessionMeta) {
  return buildNotebook({ index: meta.index, exercises: meta.exercises, progress: getProgress(), pyStats: readStats() }).find((r) => r.ref === ref)?.seed;
}

type OutcomeState = "remembered" | "same-day" | "missed" | "fixed" | "seen";
/** What to tell the learner, from the recorded step and the latest graded verdict. */
function stateOf(step: { outcome?: string; retryOk?: boolean; unchanged?: boolean } | undefined, verdict: boolean | null): OutcomeState {
  if (step?.outcome === "remembered") return step.unchanged ? "same-day" : "remembered";
  if (verdict === true) return step?.retryOk ? "fixed" : "seen";
  return "missed";
}
const HEADLINE: Record<OutcomeState, string> = {
  remembered: "Remembered. It moves further out.",
  "same-day": "Remembered. Already reviewed today, so the schedule did not change.",
  fixed: "Fixed on the retry. The schedule stays as set.",
  seen: "Correct now, but you had seen the answer. The schedule stays as set.",
  missed: `Not quite. It comes back in ${RULES.incorrectDays} day.`,
};

function Outcome({ item, state, due, understood, onUnderstood, onNext, children }: {
  item: SessionItem; state: OutcomeState; due?: string; understood?: boolean; onUnderstood(): void; onNext(): void; children?: ReactNode;
}) {
  const good = state !== "missed";
  return (
    <div role="status" className={`border-l-2 py-2 pl-4 text-sm ${good ? "border-success" : "border-danger"}`} data-testid="review-outcome">
      <p className="font-semibold text-ink">
        <span aria-hidden>{good ? "\u2713 " : "\u2717 "}</span>{HEADLINE[state]}
        {due && <span className="ml-2 font-mono text-xs font-normal text-ink-muted">next review {due}</span>}
      </p>
      {children}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {item.mistakes > 0 && !understood && (
          <Button size="sm" variant="secondary" onClick={onUnderstood}><CheckCircle2 className="h-4 w-4" aria-hidden /> I understand this now</Button>
        )}
        {understood && <span className="text-xs text-ink-muted">Marked understood: the next gap is one step longer. It becomes mastered only after a later correct review.</span>}
        <Button size="sm" onClick={onNext}>Next</Button>
      </div>
    </div>
  );
}

function Statement({ item, children }: { item: SessionItem; children?: ReactNode }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus({ preventScroll: true }); }, []); // the item is on screen: keyboard and screen reader start at its title
  return (
    <header>
      <SchemaEyebrow>{item.topicLabel}</SchemaEyebrow>
      <h2 ref={h} tabIndex={-1} className="mt-1 font-display text-2xl font-bold text-ink focus:outline-none">{item.title}</h2>
      <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-ink-muted">
        <Difficulty level={item.difficulty} />
        <span>{item.reason}</span>
        {children}
      </p>
    </header>
  );
}

function SqlItem(p: RunnerProps) {
  const { item, session } = p;
  const num = Number(item.ref.slice(4));
  const [q, setQ] = useState<Question | null>(null);
  const [failed, setFailed] = useState(false);
  const [shownAnswer, setShownAnswer] = useState(false);
  const step = session.steps[item.ref];
  const lastOk = useRef<boolean | null>(null);
  const [verdict, setVerdict] = useState<boolean | null>(null);
  useEffect(() => {
    beginReviewScope(item.ref);
    let live = true;
    const slug = item.path.split("/").pop() ?? "";
    loadQuestion(slug).then((x) => { if (live) setQ(x); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; endReviewScope(item.ref); };
  }, [item.ref, item.path]);
  if (failed) return <p role="alert" className="text-sm text-danger">This question could not load. <Link className="underline" to={item.path}>Open it on its own page</Link>.</p>;
  if (!q) return <Skeleton className="h-[420px]" />;
  const submitted = (ok: boolean) => {
    const first = p.grade(item.ref, ok);
    if (first && reviewQuestion(num, ok, { difficulty: item.difficulty, kind: "sql" }).reason === "same-day") p.onNoChange?.(item.ref);
    lastOk.current = ok;
    setVerdict(ok);
  };
  const giveUp = () => {
    const first = p.grade(item.ref, false, { answerShown: true });
    if (first) reviewQuestion(num, false, { difficulty: item.difficulty, kind: "sql" });
    setShownAnswer(true);
    setVerdict(false);
  };
  const known = Boolean(step?.outcome) && step?.outcome !== "skipped";
  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <article className="min-w-0 space-y-4">
        <Statement item={item} />
        <Markdown source={q.problem} />
        {q.objective && <p className="border-l-2 border-ink px-4 py-2 text-sm text-ink"><strong>Task:</strong> <InlineMarkdown source={q.objective} /></p>}
        {known && (
          <Outcome item={item} state={stateOf(step, verdict)} due={p.nextDue(item.ref)} understood={step?.understood}
            onUnderstood={() => { setMistakeUnderstood(item.ref, true, seedFor(item.ref, p.meta)); p.onUnderstood(item.ref); }} onNext={p.onNext}>
            {verdict === false && !shownAnswer && <p className="mt-2 text-xs text-ink-muted"><RotateCcw className="mr-1 inline h-3.5 w-3.5" aria-hidden />Retry in the editor. A retry counts as an attempt; the schedule is not changed again in this session.</p>}
            {shownAnswer && <Markdown source={"```sql\n" + q.solution + "\n```"} className="mt-2" />}
          </Outcome>
        )}
      </article>
      <div className="min-w-0">
        <Suspense fallback={<Skeleton className="h-[580px]" />}>
          <PracticePanel key={q.slug} question={q} fresh onSolved={(r) => submitted(r.correct)} />
        </Suspense>
        {!known && <button type="button" className="mt-3 text-sm text-ink-muted underline hover:text-ink" onClick={giveUp}>I don't remember: show the answer</button>}
        {known && verdict === false && !shownAnswer && !step?.answerShown && (
          <button type="button" className="mt-3 text-sm text-ink-muted underline hover:text-ink" onClick={() => { setShownAnswer(true); p.grade(item.ref, false, { answerShown: true }); }}>Show the answer</button>
        )}
      </div>
    </div>
  );
}

function PythonItem(p: RunnerProps) {
  const { item, session } = p;
  const slug = item.ref.slice(3);
  const [ex, setEx] = useState<PyExercise | null | undefined>(undefined);
  const [shownAnswer, setShownAnswer] = useState(false);
  const [verdict, setVerdict] = useState<boolean | null>(null);
  const step = session.steps[item.ref];
  useEffect(() => {
    beginReviewScope(item.ref);
    let live = true;
    loadExercise(slug).then((x) => { if (live) setEx(x ?? null); }).catch(() => { if (live) setEx(null); });
    return () => { live = false; endReviewScope(item.ref); };
  }, [item.ref, slug]);
  if (ex === undefined) return <Skeleton className="h-[420px]" />;
  if (!ex) return <p role="alert" className="text-sm text-danger">This exercise could not load. <Link className="underline" to={item.path}>Open it on its own page</Link>.</p>;
  const task: PythonTask | null = ex.task;
  const known = Boolean(step?.outcome) && step?.outcome !== "skipped";
  const checked = (ok: boolean, message: string, output?: string) => {
    // The same store calls as the practice page's Check. Inside the review scope recordPyAttempt changes the schedule once
    // (unless the item already passed today: R12, then it says so).
    const repeat = ok && advancedToday(getProgress().revision?.[item.ref]) && session.steps[item.ref]?.outcome === undefined;
    recordPyAttempt(slug, ok);
    if (repeat) p.onNoChange?.(item.ref);
    if (ok) completeExercise(item.ref);
    else recordMistake({ ref: item.ref, kind: "python", topic: ex.category || "other", category: classifyPyMistake(`${message}\n${output ?? ""}`), graded: true });
    p.grade(item.ref, ok);
    setVerdict(ok);
  };
  const giveUp = () => {
    const first = p.grade(item.ref, false, { answerShown: true });
    if (first && claimReviewSchedule(item.ref)) reviewRef(item.ref, false, { difficulty: item.difficulty, kind: "python" });
    setShownAnswer(true);
    setVerdict(false);
  };
  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <article className="min-w-0 space-y-4">
        <Statement item={item} />
        <Markdown source={splitHints(ex.body).body} className="prose-compact text-sm" />
        {known && (
          <Outcome item={item} state={stateOf(step, verdict)} due={p.nextDue(item.ref)} understood={step?.understood}
            onUnderstood={() => { setMistakeUnderstood(item.ref, true, seedFor(item.ref, p.meta)); p.onUnderstood(item.ref); }} onNext={p.onNext}>
            {verdict === false && !shownAnswer && <p className="mt-2 text-xs text-ink-muted"><RotateCcw className="mr-1 inline h-3.5 w-3.5" aria-hidden />Edit and check again. A retry counts as a check; the schedule is not changed again in this session.</p>}
            {shownAnswer && task && !task.redacted && <Markdown source={"```python-syntax\n" + task.solution + "\n```"} className="mt-2" />}
          </Outcome>
        )}
      </article>
      <div className="min-w-0 space-y-3">
        <Suspense fallback={<Skeleton className="h-[580px]" />}>
          <PythonWorkspace
            slug={slug} title={ex.title} task={task}
            defaultFiles={[
              { name: "solution.py", content: task?.starter ?? "# Write your Python solution here\n" },
              { name: "main.py", content: `# Interactive testing for ${ex.title}\nfrom solution import *\n` },
            ]}
            onCheckResult={(res) => checked(res.ok, res.message, res.output)}
            height={520}
          />
        </Suspense>
        {!known && <button type="button" className="text-sm text-ink-muted underline hover:text-ink" onClick={giveUp}>I don't remember: show the answer</button>}
        {known && verdict === false && !shownAnswer && !step?.answerShown && (
          <button type="button" className="text-sm text-ink-muted underline hover:text-ink" onClick={() => { setShownAnswer(true); p.grade(item.ref, false, { answerShown: true }); }}>Show the answer</button>
        )}
      </div>
    </div>
  );
}

/** Daily exercises and lessons have no inline runner here: open the lesson to solve it, then say how it went. */
function DailyItem(p: RunnerProps) {
  const { item, session } = p;
  const step = session.steps[item.ref];
  const known = Boolean(step?.outcome) && step?.outcome !== "skipped";
  const say = (ok: boolean) => {
    const first = p.grade(item.ref, ok, {});
    if (first && reviewRefResult(item.ref, ok, { self: true, difficulty: item.difficulty }).reason === "same-day") p.onNoChange?.(item.ref);
  };
  return (
    <div className="mt-6 max-w-2xl space-y-4">
      <Statement item={item}><span className="font-mono">self-reported</span></Statement>
      <p className="text-sm text-ink-muted">
        {item.kind === "daily" ? "Open the exercise in its lesson and try it again. Solving it there is graded and clears it from your notebook." : "Look back over this lesson from memory, then say how it went."}
        {" "}Your answer below is what you tell us: nothing grades it, so it moves the schedule but is not counted as evidence of mastery.
      </p>
      <p><a className="pq-link text-sm" href={item.path} target="_blank" rel="noopener noreferrer">Open {item.kind === "daily" ? "the exercise" : "the lesson"} in a new tab</a></p>
      {!known ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => say(true)}>I remembered it</Button>
          <Button size="sm" variant="secondary" onClick={() => say(false)}>I did not remember it</Button>
        </div>
      ) : (
        <Outcome item={item} state={stateOf(step, null)} due={p.nextDue(item.ref)} understood={step?.understood}
          onUnderstood={() => { setMistakeUnderstood(item.ref, true, seedFor(item.ref, p.meta)); p.onUnderstood(item.ref); }} onNext={p.onNext} />
      )}
    </div>
  );
}

export function SessionRunner(p: RunnerProps) {
  const Body = p.item.kind === "sql" ? SqlItem : p.item.kind === "python" ? PythonItem : DailyItem;
  return <Body key={p.item.ref} {...p} />;
}
