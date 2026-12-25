/**
 * The placement check itself: intro, one graded task per block, the path question, the result. Loaded after mount by the page
 * shell (pages/PlacementPage.tsx), so nothing here is prerendered and the engine stays out of the entry chunk.
 *
 * Grading is the practice assessment's item runners (components/assess/AssessItems.tsx: PracticePanel for SQL, the Python
 * runner for Python), and each finished task is stored as an `assess` event like any practice assessment item. The result is
 * saved with lib/placement.ts. Lessons are never marked completed here.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { usePage } from "../../SiteApp";
import { setDailyPath, useProgress } from "../../lib/progress";
import { DAY_BY_ID, PHASE_BY_ID, PATHS, dayHref, type BranchId } from "../../lib/daily";
import { newAssessmentId, recordAssessmentItem } from "../../lib/learning/assess";
import { PLACEMENT_BLOCKS, pathTitle, placementOutcome, readPlacement, savePlacement, type BlockOutcome, type PlacementRecord } from "../../lib/placement";
import { planPlacement, type PlacementItem } from "../../lib/placementPlan";
import { Button, ButtonLink, Difficulty, PageHeader, RadioCard, SegmentedProgress } from "../ui";
import { Rule, SchemaEyebrow } from "../ledger";
import { PyItem, SqlItem } from "../assess/AssessItems";

interface Open { attempts: number; passed: boolean; firstTry: boolean | null; openedAt: number }
type Step = { kind: "intro" } | { kind: "item"; i: number } | { kind: "path" } | { kind: "result"; rec: PlacementRecord; pathSet: boolean };

const QUESTIONS = PLACEMENT_BLOCKS.length + 1;

export default function PlacementCheck() {
  const { data } = usePage();
  const progress = useProgress();
  const [step, setStep] = useState<Step>({ kind: "intro" });
  const [items, setItems] = useState<PlacementItem[]>([]);
  const [sid, setSid] = useState("");
  const [outcomes, setOutcomes] = useState<Record<string, BlockOutcome>>({});
  const [open, setOpen] = useState<Open | null>(null);
  const [path, setPath] = useState<"analyst" | "engineer" | "unsure">("unsure");
  const [previous, setPrevious] = useState<PlacementRecord | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const bySqlNumber = useMemo(() => new Map(data.index.map((q) => [q.number, q])), [data.index]);

  // This component mounts after hydration, so reading storage here is safe; the effect keeps it out of render anyway.
  useEffect(() => setPrevious(readPlacement()), []);
  useEffect(() => { if (step.kind === "item" || step.kind === "path" || step.kind === "result") headingRef.current?.focus(); }, [step]);

  function start() {
    const solved = new Set<string>();
    for (const q of data.index) if (progress.questions[q.number]?.solvedAt) solved.add(`sql:${q.number}`);
    for (const e of data.exercises ?? []) if (progress.lessons?.[`py:${e.slug}`]) solved.add(`py:${e.slug}`);
    const now = Date.now();
    const planned = planPlacement(data.index, data.exercises ?? [], String(now), solved);
    if (!planned.length) return;
    setItems(planned);
    setSid(newAssessmentId(now).replace(/^as-/, "pl-"));
    setOutcomes({});
    setOpen({ attempts: 0, passed: false, firstTry: null, openedAt: now });
    setStep({ kind: "item", i: 0 });
  }

  function close(how: "answer" | "skip") {
    if (step.kind !== "item" || !open) return;
    const { block, item } = items[step.i];
    const outcome: BlockOutcome = how === "skip" && !open.passed ? "skipped" : open.passed ? "passed" : "missed";
    // Same event as a practice assessment item: first-try pass in `ok`, any-try pass in `passed`.
    // Only when the learner actually submitted something: a skip with no attempt is not a failed attempt, so it is recorded only
    // as "skipped" in the placement result and mastery and review hear nothing about it.
    if (open.attempts > 0) {
      recordAssessmentItem(sid, {
        ref: item.ref, topic: item.topic, difficulty: item.difficulty, ok: Boolean(open.firstTry), passed: open.passed, attempts: open.attempts,
        sec: (Date.now() - open.openedAt) / 1000, hints: 0, explanation: null,
      }, open.attempts);
    }
    setOutcomes((o) => ({ ...o, [block.id]: outcome }));
    if (step.i + 1 < items.length) {
      setOpen({ attempts: 0, passed: false, firstTry: null, openedAt: Date.now() });
      setStep({ kind: "item", i: step.i + 1 });
    } else {
      setOpen(null);
      setStep({ kind: "path" });
    }
  }

  function finish() {
    const chosen: BranchId | undefined = path === "unsure" ? undefined : path;
    const rec = placementOutcome(outcomes, { at: new Date().toISOString(), sid, path: chosen });
    savePlacement(rec);
    // The learner answered the path question themselves: use it only when no path is chosen yet. Never switch an existing path.
    const pathSet = Boolean(chosen && !progress.daily?.path);
    if (pathSet) setDailyPath(chosen);
    setPrevious(rec);
    setStep({ kind: "result", rec, pathSet });
  }

  const onAttempt = (passed: boolean) => setOpen((o) => (o ? { ...o, attempts: o.attempts + 1, passed: o.passed || passed, firstTry: o.firstTry ?? passed } : o));

  if (step.kind === "item") {
    const { block, item } = items[step.i];
    const slug = item.ref.startsWith("sql:") ? bySqlNumber.get(Number(item.ref.slice(4)))?.slug ?? "" : item.ref.slice(3);
    const phase = PHASE_BY_ID.get(block.phase);
    return (
      <div className="pb-16 pt-6">
        <h1 className="sr-only">Placement check</h1>
        <div className="sticky top-14 z-30 -mx-4 space-y-2 border-b border-surface-border bg-surface/95 px-4 py-3 sm:mx-0 sm:border sm:px-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="font-mono text-sm text-ink" data-testid="placement-position">Question {step.i + 1} of {QUESTIONS}</span>
            <Difficulty level={item.difficulty} />
            <span className="text-xs text-ink-muted">{block.label}{phase ? ` · Days ${phase.firstDay}–${phase.lastDay}` : ""}</span>
          </div>
          <SegmentedProgress done={step.i} total={QUESTIONS} label="Questions answered" />
        </div>
        <section aria-labelledby="pl-item" className="mt-6">
          <SchemaEyebrow section={String(step.i + 1).padStart(2, "0")}>{block.label}</SchemaEyebrow>
          <h2 id="pl-item" ref={headingRef} tabIndex={-1} className="sr-only">{block.label}</h2>
          {item.ref.startsWith("sql:") ? <SqlItem key={item.ref} slug={slug} schema={data.schema} onAttempt={onAttempt} /> : <PyItem key={item.ref} slug={slug} onAttempt={onAttempt} />}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button onClick={() => close("answer")} disabled={!open || open.attempts === 0}>Next question</Button>
            <Button variant="ghost" onClick={() => close("skip")}>{open?.passed ? "Move on" : "Skip: I have not learned this yet"}</Button>
            <p role="status" className="text-xs text-ink-muted">
              {open?.passed ? "Passed. This part of the course can be placed past." : open && open.attempts > 0 ? "Not passed yet. Try again or move on; it stays on your plan." : "Submit an answer to continue, or skip it."}
            </p>
          </div>
        </section>
      </div>
    );
  }

  if (step.kind === "path") {
    return (
      <div className="pb-16 pt-6">
        <h1 className="sr-only">Placement check</h1>
        <p className="font-mono text-sm text-ink" data-testid="placement-position">Question {QUESTIONS} of {QUESTIONS}</p>
        <SegmentedProgress className="mt-2" done={QUESTIONS - 1} total={QUESTIONS} label="Questions answered" />
        <section aria-labelledby="pl-path" className="mt-6 max-w-2xl">
          <h2 id="pl-path" ref={headingRef} tabIndex={-1} className="font-display text-xl font-bold text-ink">After day 90, which path do you want?</h2>
          <p className="mt-1 text-sm text-ink-muted">Days 1–90 are the same for everyone. You can switch paths later and keep your work.</p>
          <div role="radiogroup" aria-labelledby="pl-path" className="mt-4 grid gap-3">
            {PATHS.map((p) => <RadioCard key={p.id} name="pl-path" value={p.id} checked={path === p.id} onChange={() => setPath(p.id)} title={`${p.title} path`} description={p.summary} />)}
            <RadioCard name="pl-path" value="unsure" checked={path === "unsure"} onChange={() => setPath("unsure")} title="Not sure yet" description="Decide at day 90." />
          </div>
          <Button className="mt-6" onClick={finish}>See my result</Button>
        </section>
      </div>
    );
  }

  if (step.kind === "result") return <Result rec={step.rec} pathSet={step.pathSet} onRetake={start} headingRef={headingRef} />;

  return (
    <>
      <PageHeader eyebrow="Daily Learning" title="Placement check"
        intro={`${QUESTIONS} questions, about 20–40 minutes, free and graded in your browser. It suggests a starting day and marks the parts of the course you can skip. Nothing is marked completed.`} />
      <section aria-labelledby="pl-what" className="max-w-3xl pb-16">
        <Rule weight="heavy" />
        <h2 id="pl-what" className="pt-3 font-display text-xl font-bold text-ink">What it checks</h2>
        <ol className="mt-3">
          {PLACEMENT_BLOCKS.map((b, i) => {
            const phase = PHASE_BY_ID.get(b.phase);
            return (
              <li key={b.id} className="flex items-baseline justify-between gap-3 border-t border-surface-border py-2 text-sm">
                <span><span className="mr-2 font-mono text-xs text-ink-faint">{i + 1}</span><span className="font-medium text-ink">{b.label}</span></span>
                {phase && <span className="font-mono text-xs text-ink-muted">Days {phase.firstDay}–{phase.lastDay}</span>}
              </li>
            );
          })}
          <li className="flex items-baseline justify-between gap-3 border-t border-surface-border py-2 text-sm">
            <span><span className="mr-2 font-mono text-xs text-ink-faint">{QUESTIONS}</span><span className="font-medium text-ink">Which path you want after day 90</span></span>
            <span className="font-mono text-xs text-ink-muted">not graded</span>
          </li>
        </ol>
        <p className="mt-3 text-sm text-ink-muted">Pass a task and its days are shown as <strong className="text-ink">placed past</strong> on the roadmap. Skip anything you have not learned yet. You can open every day either way, and retake the check at any time.</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={start} disabled={!data.index.length}>{previous ? "Retake the check" : "Start the check"}</Button>
          <ButtonLink to="/daily" variant="ghost">Back to Daily Learning</ButtonLink>
        </div>
        {previous && (
          <p className="mt-4 text-sm text-ink-muted" data-testid="placement-previous">
            Your last result: start at <Link className="font-medium text-ink underline underline-offset-2" to={dayHref(DAY_BY_ID.get(previous.day)!)}>Day {DAY_BY_ID.get(previous.day)?.day}</Link> ({previous.at.slice(0, 10)}).
          </p>
        )}
      </section>
    </>
  );
}

function Result({ rec, pathSet, onRetake, headingRef }: { rec: PlacementRecord; pathSet: boolean; onRetake: () => void; headingRef: React.RefObject<HTMLHeadingElement> }) {
  const day = DAY_BY_ID.get(rec.day)!;
  const title = pathTitle(rec.path);
  return (
    <div className="max-w-3xl pb-16 pt-6">
      <h1 className="sr-only">Placement check result</h1>
      <section aria-labelledby="pl-result" data-testid="placement-result">
        <Rule weight="heavy" />
        <p className="pt-3 font-mono text-xs text-ink-muted">Your placement</p>
        <h2 id="pl-result" ref={headingRef} tabIndex={-1} className="mt-2 font-serif text-[clamp(2rem,1.4rem+2.4vw,3rem)] font-normal leading-tight text-ink">Recommended for you: Day {day.day}</h2>
        <p className="mt-1 text-sm text-ink-muted">{day.title} · {PHASE_BY_ID.get(day.phase)?.title}</p>
        <ul className="mt-5" aria-label="Results by part">
          {PLACEMENT_BLOCKS.map((b) => {
            const o = rec.blocks[b.id] ?? "skipped";
            return (
              <li key={b.id} className="flex items-baseline justify-between gap-3 border-t border-surface-border py-2 text-sm">
                <span className="font-medium text-ink">{b.label}</span>
                <span className={`font-mono text-xs ${o === "passed" ? "text-success" : "text-ink-muted"}`}>{o === "passed" ? "passed · placed past" : o === "missed" ? "not passed · on your plan" : "skipped · on your plan"}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-sm text-ink-muted">
          {rec.placed.length ? "Days placed past stay open, and nothing is marked completed: finish them any time to earn their progress." : "Nothing was placed past, so Day 1 is the place to start."}
          {title ? (pathSet ? ` Your path is now ${title}; you can switch on Daily Learning.` : ` You picked the ${title} path; your current path is unchanged, and you can switch on Daily Learning.`) : ""}
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <ButtonLink to={dayHref(day)} size="lg">Go to Day {day.day} <span aria-hidden="true">→</span></ButtonLink>
          <ButtonLink to="/daily" variant="secondary">Back to Daily Learning</ButtonLink>
          <Button variant="ghost" onClick={onRetake}>Retake</Button>
        </div>
      </section>
    </div>
  );
}
