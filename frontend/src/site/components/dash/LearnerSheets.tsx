import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { HeatBar, HeatGlyph, RowCount } from "../ledger";
import type { AttemptEvent } from "../../lib/learning/contract";
import type { LearnerModel } from "../../lib/learning/index";
import { WEAK_RULE } from "../../lib/learning/weak";
import { STATE_LABEL, dueHint, pathActions, type NextAction, type ProjectActivity } from "../../lib/dashboardModel";
import {
  DOMAINS, STATE_ORDER, assessmentRows, assessmentRuns, countsLine, domainBlocks, dueView, hasNoEvidence, improvements, readPyAssessHistory,
  recKey, repeatedMistakes, stateStep, topicInfo, weakTopics, type AssessmentRow, type DomainBlock, type TopicLine,
} from "../../lib/learnerView";
import { Group, Sheet, Waiting } from "./DashLedgers";
import { labActivity, type LabLine } from "../../lib/lab/activity";
import { labDatasetSlug } from "../../lib/projects";
import { LEARNED_COPY, NEXT_COPY, STRUGGLING_COPY } from "./learnerCopy";
import "./dash.css";

const asideLink = "font-mono text-xs font-semibold text-ink underline underline-offset-4 hover:text-ink-muted";

/** The state as a glyph (one more bar per step) and its word: the word is the cue, the glyph and hue say it again. */
export function StateMark({ state }: { state: TopicLine["state"] }) {
  return <span className="df-status"><HeatGlyph level={stateStep(state)} max={STATE_ORDER.length - 1} label={`${STATE_LABEL[state]} mastery step`} /><span>{STATE_LABEL[state]}</span></span>;
}

const Failed = () => (
  <div>
    <p className="font-semibold text-ink">The learning model could not be computed in this browser</p>
    <p className="mt-1 max-w-2xl text-sm text-ink-muted">Your progress is unaffected. Reload the page; if it keeps happening, the practice pages still work.</p>
    <RowCount className="mt-2" count={0} />
  </div>
);

// ── What you have learned ───────────────────────────────────────────────────────────────────────────────────────────────

/** How many started topics a domain shows before "Show all". */
export const TOPICS_SHOWN = 6;

function TopicRows({ lines, wide }: { lines: TopicLine[]; wide?: boolean }) {
  return (
    <ul className="df-rows">
      {lines.map((l) => (
        <li key={l.topic} className={`df-topic ${wide ? "df-topic--wide" : ""}`}>
          <Link to={l.to} className="df-topic__name">{l.label}</Link>
          <StateMark state={l.state} />
          <p className="df-topic__reason">{l.reason}</p>
        </li>
      ))}
    </ul>
  );
}

/** One domain: its state counts as words, then the started topics (all topics on request), each with its one-line reason. */
export function DomainLedger({ block, all = false }: { block: DomainBlock; all?: boolean }) {
  const [open, setOpen] = useState(false);
  const started = block.lines.filter((l) => l.state !== "not-started");
  const collapsed = started.slice(0, TOPICS_SHOWN);
  const shown = all || open ? block.lines : collapsed;
  const canToggle = !all && block.total > collapsed.length;
  return (
    <section className="df-domain" aria-label={`${block.label} topics`} data-domain={block.domain}>
      <div className="df-domain__head">
        <h3 className="df-domain__name">{block.label}</h3>
        <p className="df-domain__counts">{plural(block.total, "topic")}: {countsLine(block.counts)}</p>
      </div>
      {shown.length > 0 && <TopicRows lines={shown} wide />}
      {shown.length > 0 && <RowCount className="mt-2" count={shown.length} noun="topic" />}
      {canToggle && (
        <button type="button" className="df-more" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? "Show fewer" : block.total === 1 ? `Show the ${block.label} topic` : `Show all ${block.total} ${block.label} topics`}
        </button>
      )}
    </section>
  );
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Project completion: the count, the ones in progress, the last completed. Same facts the Projects ledger showed. */
export function ProjectsGroup({ activity }: { activity: ProjectActivity }) {
  const current = activity.current.slice(0, 2);
  const done = activity.completed.slice(0, 2);
  const rows = current.length + done.length + (current.length === 0 && activity.next ? 1 : 0);
  return (
    <Group title={`projects.completed  ${activity.completed.length} of ${activity.total}`}>
      {rows === 0 ? <p className="text-sm text-ink-muted">Guided projects appear here as you start them. <Link to="/projects-lab" className={asideLink}>Browse projects</Link></p> : (
        <ul className="df-rows">
          {current.map((r) => (
            <li key={r.meta.slug}>
              <Link to={`/projects-lab/${r.meta.slug}`} className="df-linkrow">
                <span className="df-linkrow__title">{r.meta.title}</span>
                <span className="df-linkrow__aside">{r.status}</span>
                {r.total > 0 && <span className="df-linkrow__sub"><HeatBar className="my-1" value={r.passed} max={r.total} label={`${r.meta.title}: checks passed`} showValue valueText={`${r.passed}/${r.total}`} />{r.passed} of {r.total} automated checks passed</span>}
              </Link>
            </li>
          ))}
          {current.length === 0 && activity.next && (
            <li><Link to={`/projects-lab/${activity.next.slug}`} className="df-linkrow"><span className="df-linkrow__title">{activity.next.title}</span><span className="df-linkrow__aside">suggested</span><span className="df-linkrow__sub">{activity.next.level} · checked automatically</span></Link></li>
          )}
          {done.map((r) => (
            <li key={r.meta.slug}><Link to={`/projects-lab/${r.meta.slug}`} className="df-linkrow"><span className="df-linkrow__title">{r.meta.title}</span><span className="df-linkrow__aside">completed ✓</span></Link></li>
          ))}
        </ul>
      )}
      <RowCount className="mt-1" count={rows} />
    </Group>
  );
}

/** Lines of the lab group, from the event log and project status (lib/lab/activity.ts). Exported for the tests. */
export function labLines(events: readonly AttemptEvent[] | undefined, items: readonly { ref: string }[], activity: ProjectActivity): LabLine[] {
  const cap = (r: { meta: { dataset: string } }) => labDatasetSlug(r.meta.dataset) !== null;
  return labActivity(events, items, { completed: activity.completed.filter(cap).length, inProgress: activity.current.filter(cap).length });
}

const labSub = (l: LabLine) => l.key === "capstones"
  ? `${l.done} complete (every automated check passed, checklist ticked)${l.open ? ` · ${l.open} in progress` : ""}`
  : `${l.done} passed a check${l.assisted ? `, ${l.assisted} of them with help` : ""}${l.open ? ` · ${l.open} tried, not passed yet` : ""}`;

/**
 * Phase 6 lab work: passed case tasks, fixed debugging challenges, passed pipeline stages and completed capstones. The totals come from
 * the lab catalogue (its own chunk, loaded here after mount); until it arrives the group shows nothing, never a guessed number.
 */
export function LabGroup({ events, activity }: { events?: readonly AttemptEvent[]; activity: ProjectActivity }) {
  const [items, setItems] = useState<readonly { ref: string }[] | null>(null);
  useEffect(() => {
    let live = true;
    import("../../lib/lab/items").then((m) => live && setItems(m.LAB_ITEMS), () => live && setItems([]));
    return () => { live = false; };
  }, []);
  const lines = useMemo(() => (items?.length ? labLines(events, items, activity) : []), [items, events, activity]);
  return (
    <Group title="lab.practice  verified checks">
      {items === null ? <p className="text-sm text-ink-muted" aria-busy="true">Reading your lab work.</p> : lines.length === 0 ? <p className="text-sm text-ink-muted">The lab list could not load. <Link to="/lab/cases" className={asideLink}>Open the lab</Link></p> : (
        <ul className="df-rows" data-testid="dash-lab">
          {lines.map((l) => (
            <li key={l.key}>
              <Link to={l.to} className="df-linkrow">
                <span className="df-linkrow__title">{l.title}</span>
                <span className="df-linkrow__aside text-base text-ink" data-testid={`dash-lab-${l.key}`}>{l.done} of {l.total}</span>
                <span className="df-linkrow__sub"><span className="font-mono">{l.label}</span> · {labSub(l)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <RowCount className="mt-1" count={lines.length} />
    </Group>
  );
}

export function AssessmentsGroup({ rows }: { rows: AssessmentRow[] }) {
  return (
    <Group title="assessments.results  newest first">
      {rows.length === 0 ? (
        <p className="text-sm text-ink-muted">No assessment taken yet. A <Link to="/assessment/practice" className="text-ink underline underline-offset-4">practice assessment</Link>, <Link to="/mock-interview" className="text-ink underline underline-offset-4">mock interview</Link> or <Link to="/practice/python/assessment" className="text-ink underline underline-offset-4">Python assessment</Link> shows up here.</p>
      ) : (
        <ul className="df-rows">
          {rows.map((r) => (
            <li key={r.key}>
              <Link to={r.to} className="df-linkrow">
                <span className="df-linkrow__title">{r.label}</span>
                <span className="df-linkrow__aside text-base text-ink">{r.score}</span>
                <span className="df-linkrow__sub">{r.at.slice(0, 10)} · {r.detail}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <RowCount className="mt-1" count={rows.length} noun="result" />
    </Group>
  );
}

export function ImprovementGroup({ model }: { model: LearnerModel }) {
  const imp = improvements(model.models, model.topics);
  return (
    <Group title="improvement.recent  topics">
      {imp.rows.length > 0 ? (
        <ul className="df-rows">
          {imp.rows.map((r) => (
            <li key={r.topic}>
              <Link to={r.to} className="df-linkrow">
                <span className="df-linkrow__title">{r.label}</span>
                <span className="df-linkrow__aside text-base text-ink">+{r.points} points</span>
                <span className="df-linkrow__sub">Recent attempts pass {r.points} points more often than the ones before them. {Math.round(r.recent * 100)}% of recent attempts passed.</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-muted">
          {imp.comparable === 0
            ? "Not enough history yet. A topic needs enough graded attempts to compare recent results with earlier ones."
            : `No topic has improved lately (${plural(imp.comparable, "topic")} with enough history to compare).`}
        </p>
      )}
      <RowCount className="mt-1" count={imp.rows.length} noun="topic" />
    </Group>
  );
}

export function LearnedSheet({ model, activity, mocks, events }: { model: LearnerModel; activity: ProjectActivity; mocks?: Parameters<typeof assessmentRows>[0]["mocks"]; events?: readonly AttemptEvent[] }) {
  const blocks = model.ready && !model.failed ? domainBlocks(model.models, model.topics) : [];
  const empty = model.ready && !model.failed && hasNoEvidence(model.models);
  // Python timed assessments are kept on this device only: read after mount.
  const [pyHistory, setPyHistory] = useState<ReturnType<typeof readPyAssessHistory>>([]);
  useEffect(() => setPyHistory(readPyAssessHistory()), []);
  const rows = useMemo(() => assessmentRows({ mocks, python: pyHistory, topic: assessmentRuns(events, model.items, model.topics) }), [mocks, pyHistory, events, model.items, model.topics]);
  const projects = <><ProjectsGroup activity={activity} /><LabGroup events={events} activity={activity} /></>;
  return (
    <Sheet id={LEARNED_COPY.id} title={LEARNED_COPY.title}
      aside={<Link to="/progress" className={asideLink}>All topics</Link>}
      note={LEARNED_COPY.note}>
      {!model.ready ? <Waiting kind="learned" /> : model.failed ? <Failed /> : empty ? (
        <div>
          <p className="font-semibold text-ink">Nothing learned yet</p>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">Topic mastery comes from questions you solve and exercises you pass. Your first graded attempt starts this list. The first steps are under "What to do next".</p>
          <RowCount className="mt-2" count={0} />
          <div className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-2">{projects}<AssessmentsGroup rows={rows} /></div>
        </div>
      ) : (
        <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div>{blocks.map((b) => <DomainLedger key={b.domain} block={b} />)}</div>
          <div className="space-y-8">
            <ImprovementGroup model={model} />
            {projects}
            <AssessmentsGroup rows={rows} />
          </div>
        </div>
      )}
    </Sheet>
  );
}

/** The topic ledger for /progress and /analytics: every domain, every topic, the same rows as the dashboard. */
export function TopicStrength({ model, all = false }: { model: LearnerModel; all?: boolean }) {
  const blocks = model.ready && !model.failed ? domainBlocks(model.models, model.topics) : [];
  if (!model.ready) return <Waiting kind="learned" />;
  if (model.failed) return <p className="text-sm text-ink-muted">The topic model could not be computed in this browser. Your progress is unaffected.</p>;
  return <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-2">{blocks.map((b) => <DomainLedger key={b.domain} block={b} all={all} />)}</div>;
}

/** The recommendations as cards for /analytics (the dashboard shows them as ledger rows). */
export function RecommendedCards({ model }: { model: LearnerModel }) {
  if (!model.ready) return <Waiting kind="next" />;
  if (!model.recommendations.length) return <p className="text-sm text-ink-muted">{model.failed ? "Recommendations could not be computed in this browser." : "Nothing to recommend yet: recommendations need some graded attempts. Pick any topic to start."}</p>;
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {model.recommendations.map((r) => (
        <li key={r.id} className="chamfer chamfer-edge border border-surface-border p-4">
          <p className="font-mono text-xs text-ink-faint">{DOMAINS.find((d) => d.id === topicInfo(model.topics, r.topic).domain)?.label ?? "Topic"} · {recKey(r)}</p>
          <Link to={r.to} className="mt-1 block font-semibold text-ink underline-offset-4 hover:underline">{r.title}</Link>
          <p className="mt-1 text-sm text-ink-muted"><span className="font-medium text-ink">Why: </span>{r.why}</p>
        </li>
      ))}
    </ul>
  );
}

// ── What you are struggling with ────────────────────────────────────────────────────────────────────────────────────────

export function StrugglingSheet({ model, index, exercises, dueCards }: {
  model: LearnerModel;
  index: { number: number; slug: string; title: string }[];
  exercises: { slug: string; code?: string; title: string }[];
  dueCards: number;
}) {
  const weak = model.ready && !model.failed ? weakTopics(model.models, model.topics) : [];
  const mistakes = model.ready && !model.failed ? repeatedMistakes(model.models, model.topics) : [];
  const due = dueView(model.due, index, exercises);
  const nothing = weak.length === 0 && mistakes.length === 0 && due.total === 0 && dueCards === 0;
  return (
    <Sheet id={STRUGGLING_COPY.id} title={STRUGGLING_COPY.title} help="learn-revision"
      aside={<Link to="/mistakes" className={asideLink}>Mistake notebook</Link>}
      note={STRUGGLING_COPY.note}>
      {!model.ready ? <Waiting kind="struggling" /> : model.failed ? <Failed /> : nothing ? (
        <div>
          <p className="font-semibold text-ink">Nothing flagged</p>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">
            {hasNoEvidence(model.models)
              ? "Weak topics and repeated mistakes appear once you have graded attempts. Solved questions come back here for revision on a spaced schedule."
              : `No topic shows trouble, no mistake repeats and nothing is due. A topic needs ${WEAK_RULE.minAttempts} graded attempts before it can be called weak.`}
          </p>
          <RowCount className="mt-2" count={0} />
        </div>
      ) : (
        <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <Group title="topics.weakest  evidence" count={weak.length} noun="topic">
            {weak.length === 0 ? <p className="text-sm text-ink-muted">No topic shows trouble yet. A topic needs {WEAK_RULE.minAttempts} graded attempts before it can be called weak.</p> : (
              <ul className="df-rows">
                {weak.map((w) => (
                  <li key={w.topic}>
                    <Link to={w.to} className="df-linkrow">
                      <span className="df-linkrow__title">{w.label}</span>
                      <span className="df-linkrow__aside"><StateMark state={w.state} /></span>
                      <span className="df-linkrow__sub">{w.evidence.join(" · ")}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Group>
          <div className="space-y-8">
            <Group title="revision.due  items" count={due.rows.length + (dueCards > 0 ? 1 : 0)} noun="row">
              {due.total === 0 && dueCards === 0 ? <p className="text-sm text-ink-muted">Nothing due.</p> : (
                <>
                  {due.total > 0 && (
                    <p className="mb-1 text-sm text-ink-muted">
                      <span className="font-mono font-semibold text-ink">{due.total}</span> due ({dueHint(model.due)}){due.overdue > 0 ? `, ${due.overdue} overdue` : ""}. <Link to="/review" className={asideLink}>Start revision</Link>
                    </p>
                  )}
                  <ul className="df-rows">
                    {due.rows.map((r) => (
                      <li key={r.ref}>
                        <Link to={r.to} className="df-linkrow">
                          <span className="df-linkrow__title">{r.title}</span>
                          <span className="df-linkrow__sub">{r.reason}{r.overdueDays > 0 ? ` · ${plural(r.overdueDays, "day")} overdue` : ""}</span>
                        </Link>
                      </li>
                    ))}
                    {dueCards > 0 && (
                      <li><Link to="/flashcards" className="df-linkrow"><span className="df-linkrow__title">Flashcards</span><span className="df-linkrow__aside">{dueCards} due</span><span className="df-linkrow__sub">Counted apart from the revision items above</span></Link></li>
                    )}
                  </ul>
                </>
              )}
            </Group>
            <Group title="mistakes.repeated  count" count={mistakes.length} noun="pattern">
              {mistakes.length === 0 ? <p className="text-sm text-ink-muted">No repeated mistake yet.</p> : (
                <ul className="df-rows">
                  {mistakes.map((m) => (
                    <li key={m.key} className="df-linkrow">
                      <span className="df-linkrow__title font-medium">{m.label}</span>
                      <span className="df-linkrow__aside">{m.count}×</span>
                      <span className="df-linkrow__sub">in {m.topics.join(", ")}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Group>
          </div>
        </div>
      )}
    </Sheet>
  );
}

// ── What to do next ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** The doors for a learner with no evidence (Daily Learning day 1 comes from `nextActions`, so it is not repeated here): nothing here is a number, so nothing here can be fake. */
export function firstSteps(firstLesson?: string): { key: string; to: string; title: string; detail: string }[] {
  return [
    { key: "lesson", to: firstLesson ? `/learn/${firstLesson}` : "/learn", title: "Read the first SQL lesson", detail: "Short, with graded exercises on real data in your browser." },
    { key: "sql", to: "/questions", title: "Solve a first SQL question", detail: "Pick an Easy one. Your attempt starts your topic profile." },
    { key: "python", to: "/practice/python", title: "Run a first Python exercise", detail: "Checked by tests in your browser." },
  ];
}

export function NextSheet({ model, actions, firstLesson }: { model: LearnerModel; actions: NextAction[]; firstLesson?: string }) {
  const recs = model.ready && !model.failed ? model.recommendations : [];
  const extra = pathActions(actions);
  const noEvidence = model.ready && !model.failed && hasNoEvidence(model.models);
  const steps = noEvidence && recs.length === 0 ? firstSteps(firstLesson) : [];
  const count = recs.length + extra.length + steps.length;
  return (
    <Sheet id={NEXT_COPY.id} title={NEXT_COPY.title} help="learn-next" note={NEXT_COPY.note}>
      {!model.ready ? <Waiting kind="next" /> : model.failed ? <Failed /> : (
        <>
          {count === 0 && (
            <div>
              <p className="font-semibold text-ink">Nothing to recommend right now</p>
              <p className="mt-1 max-w-2xl text-sm text-ink-muted">No topic is weak, stale or due. Pick any topic from the <Link to="/learn" className="text-ink underline underline-offset-4">learning hub</Link>, or take an <Link to="/mock-interview" className="text-ink underline underline-offset-4">assessment</Link>.</p>
            </div>
          )}
          {steps.length > 0 && <p className="mb-2 max-w-2xl text-sm text-ink-muted">You have no graded attempts yet, so there is nothing to recommend from. Start here.</p>}
          <ol className="df-rows">
            {recs.map((r, i) => (
              <li key={r.id}>
                {i === 0 ? (
                  <Link to={r.to} className="df-nextline focus-visible:outline-offset-4">
                    <span className="min-w-0">
                      <span className="df-readout__key block">{recKey(r)}</span>
                      <span className="df-nextline__title mt-1 block">{r.title}</span>
                      <span className="mt-1 block text-sm text-ink-muted">{r.why}</span>
                    </span>
                    <span className="df-nextline__go chamfer chamfer-sm" aria-hidden="true">Go <ArrowRight className="h-4 w-4" /></span>
                  </Link>
                ) : (
                  <Link to={r.to} className="df-linkrow focus-visible:outline-offset-4">
                    <span className="df-linkrow__title">{r.title}</span>
                    <span className="df-linkrow__aside" aria-hidden="true">{r.kind} →</span>
                    <span className="df-linkrow__sub">{r.why}</span>
                  </Link>
                )}
              </li>
            ))}
            {steps.map((s) => (
              <li key={s.key}>
                <Link to={s.to} className="df-linkrow focus-visible:outline-offset-4">
                  <span className="df-linkrow__title">{s.title}</span>
                  <span className="df-linkrow__aside" aria-hidden="true">start →</span>
                  <span className="df-linkrow__sub">{s.detail}</span>
                </Link>
              </li>
            ))}
            {extra.map((a) => (
              <li key={a.id}>
                <Link to={a.to} className="df-linkrow focus-visible:outline-offset-4">
                  <span className="df-linkrow__title">{a.title}</span>
                  <span className="df-linkrow__aside" aria-hidden="true">{a.kind} →</span>
                  <span className="df-linkrow__sub">{a.detail}</span>
                </Link>
              </li>
            ))}
          </ol>
          <RowCount className="mt-2" count={count} noun="action" />
        </>
      )}
    </Sheet>
  );
}
