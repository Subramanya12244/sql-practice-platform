/**
 * The practice assessment (route /assessment/practice): setup, run, results. Lazy-loaded after mount by the page shell, so the
 * engine modules it imports are not in the entry chunk or the prerender. Selection and scoring live in lib/learning/assess.ts;
 * grading is the existing SQL and Python graders (AssessItems.tsx). Results are stored only as `assess` events.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Flag } from "lucide-react";
import { usePage } from "../../SiteApp";
import { useProgress } from "../../lib/progress";
import { useLearnerModel } from "../../lib/learning/index";
import type { AssessmentSpec, ItemRef } from "../../lib/learning/contract";
import {
  assessmentHistory, clampCount, explanationFor, newAssessmentId, nextDifficulty, pickAssessmentItems, pickNextItem, poolFor, recordAssessmentItem, summariseAssessment, type ScoredItem,
} from "../../lib/learning/assess";
import { MASTERY_STATE_LABEL } from "../../lib/learning/masteryModel";
import { catalogue, topicById, topicTitle } from "../../lib/learning/topics";
import { loadQuestion } from "../../lib/data";
import { loadExercise } from "../../lib/pyExercises";
import { Button, Difficulty, PageHeader, SegmentedProgress } from "../ui";
import { SchemaEyebrow } from "../ledger";
import { AssessClock } from "./AssessClock";
import { PyItem, SqlItem } from "./AssessItems";
import { AssessResults, type ItemMeta } from "./AssessResults";
import { AssessSetup } from "./AssessSetup";
import { AssessFlows } from "./AssessFlows";
import {
  type ActiveRun, assistedHints, clearRunStorage, closeCurrent, currentItem, finishRun, firstTryOf, loadRun, openNext, saveRun, startRun, unreachedOf, withAttempt, type RunItem,
} from "./assessSession";

/** `ok` = first-try pass (accuracy and mastery); `passed` = passed on any try (H-06). */
const toResult = (i: RunItem): ScoredItem => ({ ref: i.ref, topic: i.topic, difficulty: i.difficulty, ok: firstTryOf(i), passed: i.ok, attempts: i.attempts, sec: i.sec, hints: i.hints, explanation: null });
const whySection = (body: string) => body.match(/\n## Why it matters\s*\n([\s\S]*?)(?=\n## |\n```|$)/)?.[1] ?? null;

export default function PracticeAssessment() {
  const { data } = usePage();
  const progress = useProgress();
  const learner = useLearnerModel();
  const exercises = data.exercises;
  const cat = useMemo(() => catalogue(data.index, exercises ?? []), [data.index, exercises]);
  const [run, setRun] = useState<ActiveRun | null>(() => loadRun());
  const runRef = useRef(run);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [explanations, setExplanations] = useState<Record<string, string | null>>({});
  const [loadingExplanations, setLoadingExplanations] = useState(false);

  const commit = useCallback((next: ActiveRun | null) => { runRef.current = next; setRun(next); saveRun(next); }, []);

  const bySqlNumber = useMemo(() => new Map(data.index.map((q) => [q.number, q])), [data.index]);
  const byPySlug = useMemo(() => new Map((exercises ?? []).map((e) => [e.slug, e])), [exercises]);
  const meta = useCallback((ref: string): ItemMeta => {
    if (ref.startsWith("sql:")) { const q = bySqlNumber.get(Number(ref.slice(4))); return q ? { title: `Q${q.number} ${q.title}`, path: `/questions/${q.slug}` } : { title: ref, path: "/questions" }; }
    const e = byPySlug.get(ref.slice(3));
    return e ? { title: `${e.code} ${e.title}`, path: `/practice/python/${e.slug}` } : { title: ref, path: "/practice/python" };
  }, [bySqlNumber, byPySlug]);
  const topicLabel = useCallback((id: string) => topicTitle(topicById(id), id), []);

  // ---- start ----
  function start(spec: AssessmentSpec) {
    const solved = new Set<string>();
    for (const q of data.index) if (progress.questions[q.number]?.solvedAt) solved.add(`sql:${q.number}`);
    for (const e of exercises ?? []) if (progress.lessons?.[`py:${e.slug}`]) solved.add(`py:${e.slug}`);
    const seed = `${Date.now()}`;
    const now = Date.now();
    const planned = pickAssessmentItems(spec, learner.models, data.index, exercises ?? [], seed, { solved, catalogue: cat });
    if (!planned.length) return;
    const adaptive = spec.progression === "adaptive";
    const target = adaptive ? clampCount(spec.count, poolFor(spec, cat).length) : planned.length;
    commit(startRun({ id: newAssessmentId(now), seed, spec, plan: adaptive ? planned.slice(0, 1) : planned, target, solved: [...solved], now }));
  }

  // ---- moving on ----
  const finish = useCallback((timedOut: boolean) => {
    const r = runRef.current;
    if (!r || r.finishedAt) return;
    const done = finishRun(r, Date.now(), timedOut);
    if (done.item) recordAssessmentItem(r.id, toResult(done.item), done.item.attempts);
    commit(done.run);
  }, [commit]);

  function advance(how: "answer" | "skip") {
    const r = runRef.current;
    if (!r?.current) return;
    const now = Date.now();
    const { run: closed, item } = closeCurrent(r, how, now);
    if (!item) return; // a double click on Skip right after an item opened: nothing was closed
    recordAssessmentItem(r.id, toResult(item), item.attempts);
    if (closed.results.length >= closed.target) { commit({ ...closed, finishedAt: now }); return; }
    let next: ItemRef | null;
    if (closed.spec.progression === "adaptive") {
      const want = nextDifficulty(item.difficulty, item.ok, assistedHints(item));
      next = pickNextItem(closed.spec, learner.models, poolFor(closed.spec, cat), closed.plan.map((p) => p.ref), want, closed.seed, { solved: new Set(closed.solved) });
    } else next = closed.plan[closed.results.length] ?? null;
    commit(openNext(closed, next, now));
  }

  const onAttempt = useCallback((passed: boolean) => { if (runRef.current) commit(withAttempt(runRef.current, passed)); }, [commit]);

  // Focus the item heading when the open item changes (keyboard and screen reader users land on the new item).
  const openRef = run && !run.finishedAt ? currentItem(run)?.ref : undefined;
  useEffect(() => { if (openRef) headingRef.current?.focus(); }, [openRef]);

  // ---- results: explanations come from the items themselves, loaded only for incorrect ones ----
  const finished = Boolean(run?.finishedAt);
  const missedKey = finished ? run!.results.filter((i) => !firstTryOf(i)).map((i) => i.ref).join(",") : "";
  useEffect(() => {
    if (!missedKey) { setLoadingExplanations(false); return; }
    let live = true;
    setLoadingExplanations(true);
    Promise.all(missedKey.split(",").map(async (ref): Promise<[string, string | null]> => {
      try {
        if (ref.startsWith("sql:")) {
          const q = bySqlNumber.get(Number(ref.slice(4)));
          const full = q ? await loadQuestion(q.slug) : null;
          return [ref, explanationFor({ approach: full?.approach, why: full?.why })];
        }
        const ex = await loadExercise(ref.slice(3));
        return [ref, explanationFor({ explanation: ex?.task?.explanation, why: ex ? whySection(ex.body) : null })];
      } catch { return [ref, null]; }
    })).then((rows) => { if (live) { setExplanations(Object.fromEntries(rows)); setLoadingExplanations(false); } });
    return () => { live = false; };
  }, [missedKey, bySqlNumber]);

  const result = useMemo(() => {
    if (!run?.finishedAt) return null;
    const items = run.results.map((i) => ({ ...toResult(i), explanation: firstTryOf(i) ? null : explanations[i.ref] ?? null }));
    return summariseAssessment(run.spec, items, learner.models, { id: run.id, at: new Date(run.finishedAt).toISOString(), progress, due: learner.due, now: new Date(run.finishedAt), index: data.index, exercises });
  }, [run, explanations, learner.models, learner.due, progress, data.index, exercises]);

  const stateByTopic = useMemo(() => new Map(learner.models.map((m) => [m.topic, MASTERY_STATE_LABEL[m.state]])), [learner.models]);
  const history = useMemo(() => assessmentHistory(progress.events), [progress.events]);

  // ---- render ----
  if (run && !run.finishedAt) {
    const it = currentItem(run);
    const m = it ? meta(it.ref) : null;
    const isLast = run.results.length + 1 >= run.target;
    const open = run.current;
    return (
      <div className="pb-16 pt-6">
        <h1 className="sr-only">Practice assessment</h1>
        <div className="sticky top-14 z-30 -mx-4 space-y-2 border-b border-surface-border bg-surface/95 px-4 py-3 sm:mx-0 sm:border sm:px-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="font-mono text-sm text-ink" data-testid="assess-position">Item {run.results.length + 1} of {run.target}</span>
            {it && <Difficulty level={it.difficulty} />}
            {it && <span className="text-xs text-ink-muted">{topicLabel(it.topic)}</span>}
            <span className="ml-auto flex flex-wrap items-center gap-2">
              <AssessClock endsAt={run.endsAt} onExpire={() => finish(true)} />
              <Button size="sm" variant="secondary" onClick={() => { if (window.confirm("Finish the assessment now? Items you have not submitted are listed as not reached.")) finish(false); }}>
                <Flag className="h-4 w-4" aria-hidden /> Finish now
              </Button>
            </span>
          </div>
          <SegmentedProgress done={run.results.length} total={run.target} label="Items completed" />
        </div>
        {it && m && (
          <section aria-labelledby="as-item" className="mt-6">
            <SchemaEyebrow section={String(run.results.length + 1).padStart(2, "0")}>{it.domain.toUpperCase()}</SchemaEyebrow>
            <h2 id="as-item" ref={headingRef} tabIndex={-1} className="sr-only">{m.title}</h2>
            {it.ref.startsWith("sql:") ? (
              <SqlItem key={it.ref} slug={bySqlNumber.get(Number(it.ref.slice(4)))?.slug ?? ""} schema={data.schema} onAttempt={onAttempt} />
            ) : (
              <PyItem key={it.ref} slug={it.ref.slice(3)} onAttempt={onAttempt} />
            )}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button onClick={() => advance("answer")} disabled={!open || open.attempts === 0}>
                {isLast ? "Finish and see results" : "Next item"}
              </Button>
              <Button variant="ghost" onClick={() => advance("skip")}>Skip (counts as missed)</Button>
              <p role="status" className="text-xs text-ink-muted">
                {open?.passed ? "Passed. Move on when you are ready." : open && open.attempts > 0 ? `${open.attempts} ${open.attempts === 1 ? "try" : "tries"}, not passed yet. You can keep trying or move on.` : "Submit an answer to continue, or skip."}
              </p>
            </div>
          </section>
        )}
      </div>
    );
  }

  if (run && result) {
    return (
      <>
        <PageHeader eyebrow="Assessment" title="Practice assessment results" />
        <AssessResults
          result={result}
          unreached={unreachedOf(run)}
          timedOut={Boolean(run.timedOut)}
          meta={meta}
          topicLabel={topicLabel}
          stateLabel={(t) => stateByTopic.get(t)}
          loadingExplanations={loadingExplanations}
          onAgain={() => { clearRunStorage(run); setExplanations({}); commit(null); }}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Assessment"
        title="Practice assessment"
        intro="Pick SQL, Python, Pandas or NumPy topics and answer real tasks, graded in your browser. The difficulty can adapt to how you do, and the result shows what to work on next."
      />
      <AssessFlows current="/assessment/practice" />
      <AssessSetup catalogue={cat} topics={learner.topics} models={learner.models} ready={learner.ready} history={history} onStart={start} />
    </>
  );
}
