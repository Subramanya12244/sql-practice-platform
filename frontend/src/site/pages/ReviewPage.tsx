import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { usePage } from "../SiteApp";
import { Button, ButtonLink, Container, PageHeader, ProgressBar } from "../components/ui";
import { QuestionRows, StatCard } from "../components/Figure";
import { HeatBar, RowCount, Rule, SchemaEyebrow } from "../components/ledger";
import { SessionRunner } from "../components/review/SessionRunner";
import { Seo } from "../lib/seo";
import { HelpTooltip } from "../help/HelpTooltip";
import { today, toggleRevisionMark, useProgress } from "../lib/progress";
import { LADDER, RULES, SCHEDULE_RULES, dueSummary, improvement, improvementOverTime, revisionStats, revisionStreak, scheduledItems, stage } from "../lib/revision";
import {
  SESSION_SIZE, advance, currentItem, describeItem, isFinished, itemFromRef, recordResult, sessionQueue, skipItem, startSession, summarise, topicOptions, markUnderstood, markUnchanged,
  type ItemKind, type RevSession, type SessionItem,
} from "../lib/revisionSession";
import { practiceNext } from "../lib/insights";
import { useLearnerModel } from "../lib/learning/index";
import { weakTopics } from "../lib/learning/weak";

/**
 * "Practice next" cards; shared with Home and Progress. The topics come in the learner model's order (weak topics first, by the
 * recommender's own weak.recent-failure definition, then topics under way), not from a score of this page's own (Phase 5 review H-03).
 * Before the model has loaded a learner who has started sees nothing here, so the order never flips under their eyes; a new
 * learner sees the same starting mix on the server and in the browser.
 */
export function PracticeNext({ title = "Practice next", onlyIfStarted = false }: { title?: string; onlyIfStarted?: boolean }) {
  const { data } = usePage();
  const progress = useProgress();
  const model = useLearnerModel();
  const started = Object.keys(progress.questions).length > 0;
  const picks = practiceNext(data.index, data.topics, progress, 3, model.models);
  // The first card sits in a weak topic only when the model says that topic is weak; the line says so with its numbers.
  const weakest = picks[0] ? weakTopics(model.models).find((m) => m.topic === `sql:${picks[0].topic}`) : undefined;
  const weakestLabel = weakest ? picks[0].topicLabel : undefined;
  if (!picks.length || (onlyIfStarted && !started) || (started && !model.ready)) return null;
  return (
    <section aria-labelledby="practice-next" className="mt-10">
      <h2 id="practice-next" className="flex items-center gap-2 font-display text-xl font-bold text-ink">
        <Sparkles className="h-5 w-5 text-ink-muted" aria-hidden /> {title}
      </h2>
      <p className="mt-1 text-sm text-ink-muted">
        {weakest && weakestLabel
          ? `Weak topic first: ${weakestLabel} (recent success ${Math.round(weakest.signals.recentSuccess! * 100)}% over ${weakest.signals.attempts} graded attempts). Then the topics you have started.`
          : started && model.models.length ? "From the topics you have started, lowest mastery state first." : "A starting mix across topics."}
      </p>
      <div className="mt-3"><QuestionRows questions={picks} /></div>
    </section>
  );
}

export function ReviewPage() {
  const { data } = usePage();
  const progress = useProgress();
  const [params, setParams] = useSearchParams();
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => setDay(today()), []);
  const [kind, setKind] = useState<ItemKind | "all">("all");
  const [topic, setTopic] = useState(params.get("topic") ?? "all");
  const [mark, setMark] = useState("");
  const [session, setSession] = useState<RevSession | null>(null);
  const live = useRef<RevSession | null>(null);
  const meta = useMemo(() => ({ index: data.index ?? [], exercises: data.exercises ?? [] }), [data.index, data.exercises]);
  const inputs = useMemo(() => ({ progress, index: meta.index, exercises: meta.exercises }), [progress, meta]);
  const concepts = useMemo(() => [...new Set([...meta.index.flatMap((q) => [q.topicLabel, ...q.concepts]), ...meta.exercises.flatMap((e) => e.concepts)])].sort(), [meta]);

  // Everything below depends on saved progress and today's date: it renders after mount, so the prerendered page is the same for everyone.
  const rows = useMemo(() => (day ? scheduledItems(inputs, day).flatMap((d) => describeItem(d, meta) ?? []) : []), [day, inputs, meta]);
  const topics = useMemo(() => (day ? topicOptions(inputs, meta, day) : []), [day, inputs, meta]);
  const shown = rows.filter((r) => (topic === "all" || r.topic === topic) && (kind === "all" || r.kind === kind || (kind === "daily" && r.kind === "day")));
  const parts = { overdue: shown.filter((r) => r.due < (day ?? "")), today: shown.filter((r) => r.due === day), upcoming: shown.filter((r) => day !== null && r.due > day) };
  const counts = day ? dueSummary(inputs, day) : null;
  const queue = day ? sessionQueue(inputs, meta, day, { topic: topic === "all" ? undefined : topic, kind }) : { items: [], total: 0 };
  const dueCards = day ? Object.values(progress.cards).filter((c) => c.due <= day).length : 0;

  const begin = (items: SessionItem[], scope: RevSession["scope"]) => {
    if (!items.length) return;
    const s = startSession(items, scope);
    live.current = s;
    setSession(s);
  };
  const update = (s: RevSession) => { live.current = s; setSession(s); };
  const grade = (ref: string, ok: boolean, o: { answerShown?: boolean } = {}) => {
    const { session: s, first } = recordResult(live.current!, ref, ok, o);
    update(s);
    return first;
  };
  const noChange = (ref: string) => update(markUnchanged(live.current!, ref));
  const leave = () => { live.current = null; setSession(null); };

  // /review?item=<ref> (the notebook's Retry) opens that problem as a one-item session.
  const wanted = params.get("item");
  useEffect(() => {
    if (!day || !wanted || live.current) return;
    const due = rows.find((r) => r.ref === wanted);
    const item = due ?? itemFromRef(wanted, meta, progress.mistakes?.[wanted]?.count ?? 0, day);
    if (item) begin([item], { ref: wanted });
    setParams((p) => { p.delete("item"); return p; }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, wanted]);

  // /review?start=due (the dashboard's review card) starts a session of what is due, the same queue as "Start session".
  const startDue = params.get("start") === "due";
  useEffect(() => {
    if (!day || !startDue || live.current) return;
    begin(sessionQueue(inputs, meta, day, {}).items, {});
    setParams((p) => { p.delete("start"); return p; }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, startDue]);

  const st = day ? revisionStats(progress.revision, day) : null;
  const streak = day ? revisionStreak(progress.revision, day) : null;
  const trend = day ? improvementOverTime(progress.revision, day) : null;
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "\u2014");
  const current = session ? currentItem(session) : null;

  return (
    <Container>
      <Seo title="Review queue" description="Rule-based revision of the SQL questions, Python problems and Daily exercises you have worked on." path="/review" noindex />
      <PageHeader eyebrow="Spaced repetition" title="Review queue"
        intro="Problems come back on a schedule that follows how you did: right or wrong, how many tries, whether you needed hints, how hard it is, and how long it had been. Re-solve them from memory." />

      <details className="mb-6 border-y border-surface-border py-3 text-sm">
        <summary className="cursor-pointer font-semibold text-ink">How the schedule works</summary>
        <p className="mt-2 text-ink-muted">Gaps between reviews: <strong className="text-ink">{LADDER.join(" \u2192 ")} days</strong>. Each rule below has an id; the same table is pinned by tests.</p>
        <ol className="mt-2 space-y-1 text-ink-muted">
          {SCHEDULE_RULES.map((r) => <li key={r.id}><span className="mr-2 font-mono text-xs text-ink-faint">{r.id}</span>{r.text}</li>)}
        </ol>
        <p className="mt-2 text-ink-muted">Mastered (a review status, not a topic level): you reach the longest gap, <strong className="text-ink">{LADDER[LADDER.length - 1]} days</strong>, and answer correctly {RULES.masteredAfter} times in a row. Opening a lesson never counts.</p>
        <p className="mt-1 text-ink-muted">Revision streak: days with at least one scheduled review, under the same rule as the learning streak (one missed day does not break it). Only reviews made here or through the review path count; ordinary practice does not.</p>
      </details>

      {st && streak && counts && (
        <section aria-label="Revision statistics" className="mb-8">
          <Rule weight="heavy" />
          <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3 lg:grid-cols-6">
            <StatCard label="Due now" value={counts.due} hint={`${counts.overdue} overdue`} />
            <StatCard label="Revision streak" value={`${streak.current} day${streak.current === 1 ? "" : "s"}`} hint={streak.days ? `${streak.days} review day${streak.days === 1 ? "" : "s"} recorded` : "no reviews yet"} />
            <StatCard label="Reviews this week" value={st.week.reviews} hint={st.all.reviews ? `${st.all.reviews} in total` : "none yet"} />
            <StatCard label="Remembered" value={pct(st.week.correct, st.week.reviews)} hint="this week, graded reviews" />
            <StatCard label="On time" value={pct(st.week.onTime, st.week.reviews)} hint="done by the due day" />
            <StatCard label="Mastered" value={st.mastered} hint={`${st.byStage.reduce((a, b) => a + b, 0)} scheduled`} />
          </div>
          {st.self.all.reviews > 0 && (
            <p className="mt-3 max-w-2xl text-xs text-ink-muted" data-testid="review-self-note">
              Self-reported Daily reviews ({st.self.week.reviews} this week, {st.self.all.reviews} in total, {st.self.all.correct} remembered) are not counted in these figures: nothing graded them.
            </p>
          )}
        </section>
      )}

      {session && (
        <section aria-label="Revision session" className="mb-10">
          <Rule weight="heavy" />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <SchemaEyebrow>Revision session</SchemaEyebrow>
            <span className="font-mono text-xs text-ink-muted" aria-live="polite">{isFinished(session) ? "finished" : `item ${session.cursor + 1} of ${session.items.length}`}</span>
            <span className="ml-auto flex gap-2">
              {!isFinished(session) && current && <Button size="sm" variant="ghost" onClick={() => update(advance(skipItem(session, current.ref)))}>Skip</Button>}
              {!isFinished(session) && <Button size="sm" variant="secondary" onClick={() => update({ ...session, cursor: session.items.length })}>End session</Button>}
            </span>
          </div>
          <div className="mt-2"><ProgressBar label="Session progress" value={Math.min(session.cursor, session.items.length)} max={session.items.length} /></div>
          {!isFinished(session) && current && (
            <SessionRunner item={current} session={session} meta={meta} grade={grade}
              onUnderstood={(ref) => update(markUnderstood(live.current!, ref))} onNoChange={noChange} onNext={() => update(advance(live.current!))}
              nextDue={(ref) => getDue(progress, ref)} />
          )}
          {isFinished(session) && <Summary session={session} revision={progress.revision} onLeave={leave}
            onAgain={() => { leave(); if (day) { const q = sessionQueue(inputs, meta, day, session.scope.ref ? {} : session.scope); begin(q.items, session.scope.ref ? {} : session.scope); } }} />}
        </section>
      )}

      {!session && (
        <div className="space-y-10">
          <section aria-label="Start a revision session">
            <Rule weight="heavy" />
            <div className="mt-4 flex flex-wrap items-end gap-4 text-sm">
              <SchemaEyebrow>Start a session</SchemaEyebrow>
              <label className="flex flex-col gap-1 text-xs text-ink-muted">Topic
                <select value={topic} onChange={(e) => setTopic(e.target.value)} className="border border-[color:var(--color-border-strong)] bg-surface px-2 py-1.5 text-sm text-ink">
                  <option value="all">All topics (what is due)</option>
                  {topics.map((t) => <option key={t.topic} value={t.topic}>{t.label} ({t.due} due, {t.scheduled} scheduled)</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs text-ink-muted">Kind
                <select value={kind} onChange={(e) => setKind(e.target.value as ItemKind | "all")} className="border border-[color:var(--color-border-strong)] bg-surface px-2 py-1.5 text-sm text-ink">
                  <option value="all">SQL, Python and Daily</option><option value="sql">SQL</option><option value="python">Python</option><option value="daily">Daily</option>
                </select>
              </label>
              <Button size="md" disabled={!queue.items.length} onClick={() => begin(queue.items, { topic: topic === "all" ? undefined : topic, kind })}>
                Start session{queue.items.length ? ` (${queue.items.length})` : ""}
              </Button>
              <HelpTooltip id="revision-queue" label="What is the revision queue?" />
              <Link to="/flashcards" className="ml-auto text-xs text-ink-muted underline hover:text-ink">{dueCards} flashcard{dueCards === 1 ? "" : "s"} due</Link>
            </div>
            <p className="mt-2 text-xs text-ink-muted" role="status">
              {!day ? "" : queue.total === 0
                ? (topic === "all" ? "Nothing is due. Problems join the queue when you submit or check them, or when you mark a concept below." : "Nothing scheduled matches this topic and kind.")
                : `A session takes the ${Math.min(SESSION_SIZE, queue.total)} most urgent of ${queue.total}: longest overdue, then repeated mistakes, then harder problems.`}
            </p>
          </section>

          {day && (["Overdue", "Due today", "Upcoming"] as const).map((label, k) => {
            const items = [parts.overdue, parts.today, parts.upcoming.slice(0, 30)][k];
            if (!items.length) return null;
            return (
              <section key={label} aria-label={label}>
                <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">{label}</h2>
                <ul className="mt-1 divide-y divide-surface-border border-y border-surface-border">
                  {items.map((i) => {
                    const item = progress.revision?.[i.ref];
                    const imp = item ? improvement(item) : null;
                    return (
                      <li key={i.ref} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                        <span className="w-14 shrink-0 font-mono text-xs uppercase text-ink-faint">{i.kind === "python" ? "py" : i.kind}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-ink">{i.title}</span>
                          <span className="block text-xs text-ink-muted">
                            {i.topicLabel} · {i.reason}
                            {item ? ` · ${stage(item)}, next gap ${item.interval} day${item.interval === 1 ? "" : "s"}` : ""}
                            {i.mistakes > 0 ? ` · ${i.mistakes} mistake${i.mistakes === 1 ? "" : "s"}` : ""}
                            {imp && imp.after > 0 && ` · since the first miss: ${imp.correctAfter}/${imp.after} correct`}
                          </span>
                        </span>
                        {item && <span className="flex gap-0.5" role="img" aria-label={`Recent outcomes: ${item.history.map((h) => (h.ok ? "correct" : "incorrect")).join(", ")}`}>{item.history.slice(-8).map((h, n) => <span key={n} aria-hidden className={`h-2 w-2 ${h.ok ? "rounded-full bg-success" : "bg-danger"}`} />)}</span>}
                        <span className="w-24 shrink-0 text-right font-mono text-xs text-ink-faint">{i.due === day ? "today" : i.overdueDays > 0 ? `${i.overdueDays}d overdue` : i.due}</span>
                        {label !== "Upcoming" && <Button size="sm" variant="secondary" aria-label={`Review ${i.title}`} onClick={() => begin([i], { ref: i.ref })}>Review</Button>}
                      </li>
                    );
                  })}
                </ul>
                <RowCount count={items.length} noun="problem" className="mt-1" />
              </section>
            );
          })}
          {day && shown.length === 0 && (
            <div>
              <p className="font-semibold text-ink">Nothing scheduled{topic !== "all" || kind !== "all" ? " for this filter" : " yet"}.</p>
              <RowCount count={0} noun="problem" />
            </div>
          )}

          {trend && (
            <section aria-label="Improvement over time">
              <Rule weight="heavy" />
              <h2 className="mt-4 font-display text-lg font-bold text-ink">Improvement over time</h2>
              {!trend.enough ? (
                <p className="mt-1 text-sm text-ink-muted">Your review history is too short to show a trend: it needs reviews in at least 2 different weeks{trend.weeksWithReviews ? ` (so far ${trend.weeksWithReviews})` : ""}. Reviews made here are counted, ordinary practice is not.</p>
              ) : (
                <p className="mt-1 text-sm text-ink-muted">Remembered share, first to latest week with reviews: {trend.change! >= 0 ? "+" : ""}{trend.change} points. Based on the last 20 outcomes kept per problem.</p>
              )}
              {trend.weeksWithReviews > 0 && <ul className="mt-2 space-y-1">
                {trend.points.map((w) => (
                  <li key={w.start} className="flex items-center gap-3 text-xs">
                    <span className="w-24 shrink-0 font-mono text-ink-faint">week of {w.start.slice(5)}</span>
                    {w.reviews ? <HeatBar value={w.remembered} max={w.reviews} label={`Week of ${w.start}: ${w.remembered} of ${w.reviews} reviews remembered`} showValue /> : <span className="text-ink-faint">no reviews</span>}
                    <span className="font-mono tabular-nums text-ink-muted">{w.remembered}/{w.reviews}</span>
                  </li>
                ))}
              </ul>}
              {trend.weeksWithReviews > 0 && <RowCount count={trend.points.length} noun="week" className="mt-1" />}
            </section>
          )}

          <section aria-label="Marked concepts">
            <Rule weight="heavy" />
            <h2 className="mt-4 text-sm font-semibold text-ink">Concepts to revise</h2>
            <p className="text-xs text-ink-muted">Marked concepts put every problem that uses them into today's queue until you unmark them. Unmark one when you are sure of it.</p>
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (mark.trim()) { toggleRevisionMark(mark); setMark(""); } }}>
              <input list="concepts" value={mark} onChange={(e) => setMark(e.target.value)} placeholder="e.g. Window Functions, LEFT JOIN, generators" aria-label="Concept to revise"
                className="min-w-0 flex-1 border border-[color:var(--color-border-strong)] bg-surface px-2 py-1.5 text-sm text-ink" />
              <datalist id="concepts">{concepts.map((c) => <option key={c} value={c} />)}</datalist>
              <Button size="sm" type="submit">Mark</Button>
            </form>
            {(progress.revisionMarks ?? []).length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-1.5">{progress.revisionMarks!.map((m) => <li key={m}><button type="button" onClick={() => toggleRevisionMark(m)} className="border border-[color:var(--color-border-strong)] bg-surface-soft px-2 py-0.5 text-xs text-ink" aria-label={`Unmark ${m}`}>{m} {"\u00d7"}</button></li>)}</ul>
            )}
            <p className="mt-3 text-xs text-ink-muted">Mistakes you want to look at again: <Link to="/mistakes" className="underline">open the mistake notebook</Link>.</p>
          </section>
        </div>
      )}

      {!session && day && counts?.due === 0 && <PracticeNext />}
    </Container>
  );
}

const getDue = (p: { revision?: Record<string, { due: string }> }, ref: string) => p.revision?.[ref]?.due;

function Summary({ session, revision, onLeave, onAgain }: { session: RevSession; revision: Parameters<typeof summarise>[1]; onLeave(): void; onAgain(): void }) {
  const s = summarise(session, revision);
  return (
    <div className="mt-6 max-w-2xl" data-testid="review-summary">
      <h2 tabIndex={-1} className="font-display text-xl font-bold text-ink">Session summary</h2>
      {s.reviewed === 0 ? (
        <p className="mt-2 text-sm text-ink-muted">You did not review anything this time{s.skipped ? `: ${s.skipped} skipped` : ""}. Nothing was changed.</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-ink">
            {s.remembered} of {s.reviewed} remembered on the first try. {s.missed > 0 && `${s.missed} missed${s.fixedOnRetry ? `, ${s.fixedOnRetry} fixed on a retry` : ""}${s.stillMissed ? `, ${s.stillMissed} still to work on` : ""}. `}
            {s.understood > 0 && `${s.understood} marked understood. `}{s.skipped > 0 && `${s.skipped} skipped. `}
            {s.unchanged > 0 && `${s.unchanged} had already passed today, so the schedule did not change. `}
            {s.nextReview && <>The next review is due {s.nextReview}.</>}
          </p>
          <ul className="mt-3 divide-y divide-surface-border border-y border-surface-border text-sm">
            {s.byTopic.map((t) => <li key={t.topic} className="flex justify-between py-1.5"><span className="text-ink">{t.label}</span><span className="font-mono tabular-nums text-ink-muted">{t.remembered}/{t.reviewed} remembered</span></li>)}
          </ul>
          <RowCount count={s.byTopic.length} noun="topic" className="mt-1" />
        </>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" onClick={onLeave}>Back to the queue</Button>
        <Button size="sm" variant="secondary" onClick={onAgain}>Start another session</Button>
        <ButtonLink to="/mistakes" size="sm" variant="ghost">Mistake notebook</ButtonLink>
      </div>
    </div>
  );
}
