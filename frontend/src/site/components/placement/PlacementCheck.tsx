/**
 * The placement check itself: intro, one graded task per block, the path question, the result. Loaded after mount by the page
 * shell (pages/PlacementPage.tsx), so nothing here is prerendered and the engine stays out of the entry chunk.
 *
 * Grading is the practice assessment's item runners (components/assess/AssessItems.tsx: PracticePanel for SQL, the Python
 * runner for Python), and each finished task is stored as an `assess` event like any practice assessment item. The result is
 * saved with lib/placement.ts. Lessons are never marked completed here.
 *
 * Resumable (brief Phase E): the run is kept as a draft (placementDraft.ts) from start to result, so a reload or a browser restart
 * offers "Resume" or "Start over" (with a confirmation). The draft's `attemptId` is the run's `sid`: assess event ids are
 * `${sid}:${ref}`, so a task replayed after a resume, or a second "See my result" (double click, another tab, a reload while
 * finishing), never adds an event or a history row, and a result already saved for that `sid` is shown instead of saved again.
 * Storage is read only in effects (this component mounts after hydration anyway).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { usePage } from "../../SiteApp";
import { getProgress, setDailyPath, useProgress } from "../../lib/progress";
import { DAY_BY_ID, PHASE_BY_ID, PATHS, dayHref, type BranchId } from "../../lib/daily";
import { newAssessmentId, recordAssessmentItem } from "../../lib/learning/assess";
import { PLACEMENT_BLOCKS, PLACEMENT_DRAFT_VERSION, pathTitle, placementOutcome, readPlacement, savePlacement, type BlockOutcome, type PlacementRecord } from "../../lib/placement";
import { planPlacement, type PlacementItem } from "../../lib/placementPlan";
import { Button, ButtonLink, Difficulty, PageHeader, RadioCard, SegmentedProgress } from "../ui";
import { Rule, SchemaEyebrow } from "../ledger";
import { PyItem, SqlItem } from "../assess/AssessItems";
import { PLACEMENT_ASSESSMENT, fromDraftItems, readDraft, removeDraft, toDraftItems, writeDraft, type DraftRead, type PathAnswer, type PlacementDraft } from "./placementDraft";

interface Open { attempts: number; passed: boolean; firstTry: boolean | null; openedAt: number }
type Step = { kind: "intro" } | { kind: "item"; i: number } | { kind: "path" } | { kind: "result"; rec: PlacementRecord; pathSet: boolean };

const QUESTIONS = PLACEMENT_BLOCKS.length + 1;
const freshOpen = (): Open => ({ attempts: 0, passed: false, firstTry: null, openedAt: Date.now() });
const UNSAVED_NOTE = "This browser is not keeping site data, so this check is not saved: leaving or reloading the page starts it again.";

export default function PlacementCheck() {
  const { data } = usePage();
  const progress = useProgress();
  const [step, setStep] = useState<Step>({ kind: "intro" });
  const [items, setItems] = useState<PlacementItem[]>([]);
  const [sid, setSid] = useState("");
  const [outcomes, setOutcomes] = useState<Record<string, BlockOutcome>>({});
  const [open, setOpen] = useState<Open | null>(null);
  const [path, setPath] = useState<PathAnswer>("unsure");
  const [previous, setPrevious] = useState<PlacementRecord | null>(null);
  const [startedAt, setStartedAt] = useState("");
  /** The stored draft as found on arrival: null until read (after mount). */
  const [draft, setDraft] = useState<DraftRead | null>(null);
  const [confirmOver, setConfirmOver] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [notice, setNotice] = useState("");
  const finishing = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const confirmRef = useRef<HTMLParagraphElement>(null);
  const bySqlNumber = useMemo(() => new Map(data.index.map((q) => [q.number, q])), [data.index]);
  const exists = useMemo(() => {
    const slugs = new Set((data.exercises ?? []).map((e) => e.slug));
    return (ref: string) => (ref.startsWith("sql:") ? bySqlNumber.has(Number(ref.slice(4))) : !slugs.size || slugs.has(ref.slice(3)));
  }, [bySqlNumber, data.exercises]);

  // This component mounts after hydration, so reading storage here is safe; the effect keeps it out of render anyway.
  useEffect(() => {
    const prev = readPlacement();
    setPrevious(prev);
    let found = readDraft();
    if (found.kind === "ok") {
      // Already finished (the result for this run is saved; a reload landed between the two writes): not a draft any more.
      if (prev?.sid === found.draft.attemptId) { removeDraft(); found = { kind: "none" }; }
      // A task that no longer exists cannot be resumed honestly.
      else if (!fromDraftItems(found.draft.items, exists)) found = { kind: "ignored", reason: "outdated" };
    }
    setDraft(found);
    // Read once on arrival; `exists` only changes with the page data, which is fixed for this route.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (step.kind === "item" || step.kind === "path" || step.kind === "result") headingRef.current?.focus(); }, [step]);
  useEffect(() => { if (confirmOver) confirmRef.current?.focus(); }, [confirmOver]);

  // Keep the run on every answer and every move. Only while a question is open: the result step removes it (finish).
  useEffect(() => {
    if ((step.kind !== "item" && step.kind !== "path") || !sid) return;
    const now = Date.now();
    const ok = writeDraft({
      v: PLACEMENT_DRAFT_VERSION, attemptId: sid, assessment: PLACEMENT_ASSESSMENT, status: "in-progress", startedAt, updatedAt: new Date(now).toISOString(),
      index: step.kind === "item" ? step.i : items.length, items: toDraftItems(items), outcomes,
      open: step.kind === "item" && open ? { attempts: open.attempts, passed: open.passed, firstTry: open.firstTry, spentMs: Math.max(0, now - open.openedAt) } : null,
      path,
    });
    setUnsaved(!ok);
  }, [step, sid, items, outcomes, open, path, startedAt]);

  function resume() {
    if (draft?.kind !== "ok") return;
    const d = draft.draft;
    const restored = fromDraftItems(d.items, exists);
    if (!restored) { setDraft({ kind: "ignored", reason: "outdated" }); return; }
    finishing.current = false;
    setItems(restored);
    setSid(d.attemptId);
    setStartedAt(d.startedAt);
    setOutcomes(d.outcomes);
    setPath(d.path);
    setNotice("");
    setConfirmOver(false);
    setDraft({ kind: "none" });
    if (d.index < restored.length) {
      const o = d.open ?? { attempts: 0, passed: false, firstTry: null, spentMs: 0 };
      // Time away from the page is not counted: the clock restarts from the active time already spent.
      setOpen({ attempts: o.attempts, passed: o.passed, firstTry: o.firstTry, openedAt: Date.now() - o.spentMs });
      setStep({ kind: "item", i: d.index });
    } else {
      setOpen(null);
      setStep({ kind: "path" });
    }
  }

  function startOver() {
    // Confirmed by the learner: the old run's answers go; tasks it already submitted stay in practice history.
    removeDraft();
    setConfirmOver(false);
    setDraft({ kind: "none" });
    start();
  }

  function start() {
    const solved = new Set<string>();
    for (const q of data.index) if (progress.questions[q.number]?.solvedAt) solved.add(`sql:${q.number}`);
    for (const e of data.exercises ?? []) if (progress.lessons?.[`py:${e.slug}`]) solved.add(`py:${e.slug}`);
    const now = Date.now();
    const planned = planPlacement(data.index, data.exercises ?? [], String(now), solved);
    if (!planned.length) return;
    finishing.current = false;
    setItems(planned);
    setSid(newAssessmentId(now).replace(/^as-/, "pl-"));
    setStartedAt(new Date(now).toISOString());
    setOutcomes({});
    setPath("unsure");
    setNotice("");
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
    setNotice("");
    if (step.i + 1 < items.length) {
      setOpen(freshOpen());
      setStep({ kind: "item", i: step.i + 1 });
    } else {
      setOpen(null);
      setStep({ kind: "path" });
    }
  }

  function finish() {
    if (finishing.current || step.kind !== "path") return; // a second click before the result renders
    // Complete runs only: every task answered or skipped. Otherwise go back to the first open one.
    const missing = items.findIndex((it) => !outcomes[it.block.id]);
    if (missing >= 0) {
      setOpen(freshOpen());
      setNotice("Answer or skip this question first; the result needs every question.");
      setStep({ kind: "item", i: missing });
      return;
    }
    finishing.current = true;
    // Finished already (another tab, or an earlier click whose screen was lost): show that result, save nothing again.
    const saved = readPlacement();
    if (saved && saved.sid === sid) {
      removeDraft();
      setPrevious(saved);
      setStep({ kind: "result", rec: saved, pathSet: false });
      return;
    }
    const chosen: BranchId | undefined = path === "unsure" ? undefined : path;
    const rec = placementOutcome(outcomes, { at: new Date().toISOString(), sid, path: chosen });
    savePlacement(rec);
    // The learner answered the path question themselves: use it only when no path is chosen yet. Never switch an existing path.
    const pathSet = Boolean(chosen && !getProgress().daily?.path);
    if (pathSet) setDailyPath(chosen);
    removeDraft();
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
          {unsaved && <p className="text-xs text-ink-muted" data-testid="placement-unsaved">{UNSAVED_NOTE}</p>}
        </div>
        <section aria-labelledby="pl-item" className="mt-6">
          {notice && <p role="alert" className="mb-3 text-sm text-ink">{notice}</p>}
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
        {unsaved && <p className="mt-2 text-xs text-ink-muted" data-testid="placement-unsaved">{UNSAVED_NOTE}</p>}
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
        {draft?.kind === "ok" ? (
          <ResumeChoice draft={draft.draft} confirming={confirmOver} confirmRef={confirmRef} onResume={resume}
            onAskStartOver={() => setConfirmOver(true)} onStartOver={startOver}
            onKeep={() => { setConfirmOver(false); requestAnimationFrame(() => document.getElementById("pl-start-over")?.focus()); }} />
        ) : (
          <>
            {draft?.kind === "ignored" && (
              <p className="mt-4 text-sm text-ink-muted" data-testid="placement-draft-ignored">
                A check saved earlier in this browser {draft.reason === "outdated" ? "was made for an older version of the check" : "could not be read"}, so it cannot be resumed. Starting the check replaces it.
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={start} disabled={!data.index.length || draft === null}>{previous ? "Retake the check" : "Start the check"}</Button>
              <ButtonLink to="/daily" variant="ghost">Back to Daily Learning</ButtonLink>
            </div>
          </>
        )}
        {previous && (
          <p className="mt-4 text-sm text-ink-muted" data-testid="placement-previous">
            Your last result: start at <Link className="font-medium text-ink underline underline-offset-2" to={dayHref(DAY_BY_ID.get(previous.day)!)}>Day {DAY_BY_ID.get(previous.day)?.day}</Link> ({previous.at.slice(0, 10)}).
          </p>
        )}
      </section>
    </>
  );
}

function ResumeChoice({ draft, confirming, confirmRef, onResume, onAskStartOver, onStartOver, onKeep }: {
  draft: PlacementDraft; confirming: boolean; confirmRef: React.RefObject<HTMLParagraphElement>;
  onResume: () => void; onAskStartOver: () => void; onStartOver: () => void; onKeep: () => void;
}) {
  const answered = Object.keys(draft.outcomes).length;
  return (
    <div className="mt-6 border border-surface-border bg-surface-soft p-4" data-testid="placement-resume">
      <h2 id="pl-resume" className="font-display text-lg font-bold text-ink">You have a check in progress</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Question {Math.min(draft.index, draft.items.length) + 1} of {draft.items.length + 1}, {answered} answered or skipped. Started {draft.startedAt.slice(0, 10)}. It is saved in this browser.
      </p>
      {!confirming ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={onResume}>Resume the check</Button>
          <Button id="pl-start-over" variant="secondary" onClick={onAskStartOver}>Start over</Button>
          <ButtonLink to="/daily" variant="ghost">Back to Daily Learning</ButtonLink>
        </div>
      ) : (
        <div role="group" aria-labelledby="pl-confirm" className="mt-4 border-l-2 border-ink pl-3">
          <p id="pl-confirm" ref={confirmRef} tabIndex={-1} className="text-sm text-ink">
            Start over? The answers in this check so far will be discarded. Tasks you already submitted stay in your practice history.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button variant="secondary" onClick={onStartOver}>Yes, start over</Button>
            <Button onClick={onKeep}>Keep my progress</Button>
          </div>
        </div>
      )}
    </div>
  );
}

const listOf = (labels: string[]) => (labels.length < 2 ? labels.join("") : `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}`);

function Result({ rec, pathSet, onRetake, headingRef }: { rec: PlacementRecord; pathSet: boolean; onRetake: () => void; headingRef: React.RefObject<HTMLHeadingElement> }) {
  const day = DAY_BY_ID.get(rec.day)!;
  const phase = PHASE_BY_ID.get(day.phase);
  const title = pathTitle(rec.path);
  // Only what the outcomes support: one task per part. A miss is a submitted answer that did not pass; a skip measured nothing.
  const checked = PLACEMENT_BLOCKS.filter((b) => rec.blocks[b.id]);
  const labels = (o: BlockOutcome) => checked.filter((b) => rec.blocks[b.id] === o).map((b) => b.label);
  const passed = labels("passed");
  const missed = labels("missed");
  const skipped = labels("skipped");
  const covered = PLACEMENT_BLOCKS.some((b) => b.phase === day.phase);
  return (
    <div className="max-w-3xl pb-16 pt-6">
      <h1 className="sr-only">Placement check result</h1>
      <section aria-labelledby="pl-result" data-testid="placement-result">
        <Rule weight="heavy" />
        <p className="pt-3 font-mono text-xs text-ink-muted">Your placement</p>
        <h2 id="pl-result" ref={headingRef} tabIndex={-1} className="mt-2 font-serif text-[clamp(2rem,1.4rem+2.4vw,3rem)] font-normal leading-tight text-ink">Recommended for you: Day {day.day}</h2>
        <p className="mt-1 text-sm text-ink-muted">{day.title} · {phase?.title}</p>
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
        <h3 className="mt-6 font-display text-base font-bold text-ink">Why this day</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-muted" data-testid="placement-why">
          <li>You passed {passed.length} of {checked.length} {checked.length === 1 ? "check" : "checks"}, one short task per part{passed.length ? `: ${listOf(passed)}` : ""}.</li>
          <li>
            {rec.placed.length
              ? `Day ${day.day} is where ${phase?.title ?? "the next part"} starts: the first part of days 1–90 that the check did not place past${covered ? "" : " (the check has no task for this part)"}.`
              : "Nothing was placed past, so the plan starts at Day 1."}
          </li>
          {missed.length > 0 && <li>Looked weak: {listOf(missed)}. You submitted an answer that did not pass, so {missed.length === 1 ? "that part stays" : "those parts stay"} on your plan.</li>}
          {skipped.length > 0 && <li>Not measured: {listOf(skipped)} (skipped). A skip says nothing about your level; {skipped.length === 1 ? "that part stays" : "those parts stay"} on your plan.</li>}
        </ul>
        <p className="mt-3 text-sm text-ink-muted">
          This is advice, not a grade: one task per part cannot measure everything.{" "}
          {rec.placed.length ? "Days placed past stay open, and nothing is marked completed: finish them any time to earn their progress." : "Nothing was placed past, so Day 1 is the place to start."}
          {title ? (pathSet ? ` Your path is now ${title}; you can switch on Daily Learning.` : ` You picked the ${title} path; your current path is unchanged, and you can switch on Daily Learning.`) : ""}
        </p>
        <p className="mt-2 text-sm text-ink-muted">
          To change your path yourself, open <Link className="font-medium text-ink underline underline-offset-2" to="/daily">Daily Learning</Link> and pick &ldquo;Switch to this path&rdquo; under the path you want. Days 1–90 are the same on both paths.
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
