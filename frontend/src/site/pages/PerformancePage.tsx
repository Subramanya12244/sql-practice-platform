import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart3, Clock, Flame, Target, Timer, Trophy } from "lucide-react";
import { usePage } from "../SiteApp";
import { Badge, ButtonLink, Card, Container, EmptyState, ErrorState, PageHeader, SectionHeader, Skeleton } from "../components/ui";
import { StatCard } from "../components/Figure";
import { Seo } from "../lib/seo";
import { STREAK_RULE, longestStreakOf, streakOf, today, useProgress } from "../lib/progress";
import { readStats, type PyStat } from "../lib/pyPractice";
import { formatDuration } from "../lib/solveSessions";
import { heatmap, overall, streaks, topicRows, weeklySeconds } from "../lib/solveAnalytics";
import { generateInsights } from "../lib/learningInsights";
import { useLearnerModel } from "../lib/learning/index";
import { STATE_LABEL } from "../lib/dashboardModel";
import { RecommendedCards, TopicStrength } from "../components/dash/LearnerLazy";
import { HelpTooltip } from "../help/HelpTooltip";

const CELL = ["bg-surface-soft", "bg-accent/25", "bg-accent/50", "bg-accent/75", "bg-accent"];
const n = (v: number | null, f: (x: number) => string = String) => (v === null ? "—" : f(v));
const hours = (sec: number) => (sec < 3600 ? `${Math.round(sec / 60)} min` : `${(sec / 3600).toFixed(1)} h`);

function Heatmap({ sessions }: { sessions: ReturnType<typeof useProgress>["sessions"] }) {
  const t = today();
  const list = sessions ?? [];
  const h = useMemo(() => heatmap(list, t, 26), [list, t]);
  const { activeDays } = useProgress();
  // The streak is the one shared by every page (every learning action); "days practised" stays specific to timed sessions.
  const st = useMemo(() => ({ current: streakOf(activeDays, t, STREAK_RULE), longest: longestStreakOf(activeDays, STREAK_RULE), activeDays: streaks(list, t).activeDays }), [activeDays, list, t]);
  const weeks = useMemo(() => weeklySeconds(list, t, 8), [list, t]);
  const maxW = Math.max(1, ...weeks.map((w) => w.sec));
  return (
    <Card pad="md" as="section" aria-label="Practice activity">
      <div className="grid gap-3 sm:grid-cols-4">
        <StatCard label="Practice time" value={hours(h.total)} hint="last 26 weeks" icon={Clock} />
        <StatCard label="Current streak" value={`${st.current} day${st.current === 1 ? "" : "s"}`} hint="any learning action, through today" icon={Flame} />
        <StatCard label="Longest streak" value={`${st.longest} day${st.longest === 1 ? "" : "s"}`} icon={Trophy} />
        <StatCard label="Days practised" value={st.activeDays} hint="days with a timed session" icon={Target} />
      </div>
      <div className="mt-4 overflow-x-auto pb-1">
        <div role="group" aria-label="Daily practice heatmap, oldest week on the left" className="flex w-max gap-[3px]">
          {h.columns.map((col, c) => (
            <div key={c} className="flex flex-col gap-[3px]">
              {col.map((d, r) => d
                ? <span key={r} title={`${d.day}: ${d.sec ? formatDuration(d.sec) : "no practice"}`} aria-label={`${d.day}: ${d.sec ? formatDuration(d.sec) : "no practice"}`} role="img" className={`h-3 w-3 rounded-[3px] ${CELL[d.level]}`} />
                : <span key={r} className="h-3 w-3" aria-hidden />)}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-faint">
        <span>Built from timed practice sessions, not page visits. Days are UTC. Rest days are fine: nothing here counts against you.</span>
        <span className="inline-flex items-center gap-1" aria-hidden>Less {CELL.map((c, i) => <span key={i} className={`h-3 w-3 rounded-[3px] ${c}`} />)} More</span>
      </div>
      <div className="mt-4" role="group" aria-label="Practice time per week">
        <p className="text-xs font-medium text-ink-muted">Weekly practice</p>
        <div className="mt-1.5 flex h-24 gap-1.5">
          {weeks.map((w) => (
            <div key={w.week} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`Week of ${w.week}: ${w.sec ? formatDuration(w.sec) : "none"}`}>
              <div className="flex min-h-0 w-full flex-1 items-end">
                <div className="w-full rounded-t bg-accent" style={{ height: `${Math.max(w.sec ? 8 : 3, (w.sec / maxW) * 100)}%`, opacity: w.sec ? 0.8 : 0.25 }} />
              </div>
              <span className="text-[10px] text-ink-faint">{w.week}</span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

export function PerformancePage() {
  const { data } = usePage();
  const progress = useProgress();
  const [mounted, setMounted] = useState(false);
  const [pyStats, setPyStats] = useState<Record<string, PyStat>>({});
  useEffect(() => { setMounted(true); setPyStats(readStats()); }, []);
  const sessions = progress.sessions ?? [];
  const index = data.index ?? [];
  const exercises = data.exercises ?? [];

  // Topic strength, the weak/foundation/strength insights and the recommendations are the shared learner model (the same as the dashboard and /progress).
  const model = useLearnerModel();
  const calc = useMemo(() => {
    if (!mounted || !index.length) return null;
    const inputs = { index, exercises, progress, pyStats, sessions };
    const rows = topicRows(inputs);
    return {
      o: overall(sessions), rows,
      insights: generateInsights({ ...inputs, today: today(), models: model.models }),
    };
  }, [mounted, index, exercises, progress, pyStats, sessions, model.models]);
  const stateOf = useMemo(() => new Map(model.models.map((m) => [m.topic, m])), [model.models]);

  return (
    <Container>
      <Seo title="Performance analytics" description="Your solve times, attempts, topic strength and practice activity on DataForge." path="/analytics" noindex />
      <PageHeader eyebrow="Dashboard" title="Performance analytics" intro="How you practise, built from the timer that starts when you open a challenge. Time is active time: paused time and idle tabs are not counted." />
      {!index.length ? (
        <ErrorState title="Analytics could not load">The question list is unavailable. Reload the page to try again.</ErrorState>
      ) : !calc ? (
        <div className="grid gap-3 sm:grid-cols-3" aria-busy="true" aria-label="Loading analytics">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : (
        <div className="space-y-8">
          {!sessions.length && (
            <EmptyState icon={Timer} title="No timed sessions yet"
              action={<ButtonLink to="/questions" variant="primary" size="sm">Start a SQL question</ButtonLink>}>
              Open any SQL or Python challenge: the timer starts by itself and your first solve fills this page. Topic strength below already uses what you solved before.
            </EmptyState>
          )}

          <section data-help="analytics-overall" aria-labelledby="overall"><SectionHeader id="overall" title="Overall" description="From timed sessions on this device and your account." />
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard label="Active learning time" value={n(sessions.length ? calc.o.totalActiveSec : null, formatDuration)} icon={Clock} />
              <StatCard label="Challenges attempted" value={calc.o.attempted} hint={`${calc.o.sessions} session${calc.o.sessions === 1 ? "" : "s"}`} icon={BarChart3} />
              <StatCard label="Challenges completed" value={calc.o.completed} icon={Trophy} />
              <StatCard label="Success rate" value={n(calc.o.successRate, (x) => `${x}%`)} hint="completed of attempted" icon={Target} />
              <StatCard label="Average solve time" value={n(calc.o.avgSolveSec, formatDuration)} hint={<HelpTooltip id="solve-time" label="What is solve time?" />} />
              <StatCard label="Fastest solve" value={n(calc.o.fastest?.sec ?? null, formatDuration)} hint={calc.o.fastest ? calc.o.fastest.ref.replace("sql:", "Q").replace("py:", "") : undefined} />
              <StatCard label="Attempts per solve" value={n(calc.o.avgAttemptsPerSolve)} hint="average, lower is cleaner" />
            </div>
          </section>

          <section data-help="analytics-activity" aria-labelledby="activity"><SectionHeader id="activity" title="Activity" /><Heatmap sessions={progress.sessions} /></section>

          {calc.insights.length > 0 && (
            <section aria-labelledby="insights"><SectionHeader id="insights" title="What your records say" description="Short observations, each with what it is based on. They appear only when there is enough data." />
              <ul className="space-y-2">
                {calc.insights.map((x) => (
                  <li key={x.id}><Card pad="md" className={x.severity === "warn" ? "border-warn/40" : ""}>
                    <p className="text-sm font-medium text-ink">{x.text}</p>
                    <p className="mt-0.5 text-xs text-ink-muted"><span className="font-medium">Based on: </span>{x.evidence}</p>
                    {x.action && <Link to={x.action.path} className="mt-1.5 inline-block text-xs font-medium text-ink hover:underline">{x.action.label}</Link>}
                  </Card></li>
                ))}
              </ul>
            </section>
          )}

          <section data-help="analytics-strength" aria-labelledby="strength"><SectionHeader id="strength" title="Topic strength" description="Six states from your graded attempts: reading a lesson never counts, and every row says why. The same model as the dashboard and Progress." action={<HelpTooltip id="topic-strength" label="How is topic strength worked out?" />} />
            <TopicStrength model={model} />
          </section>

          <section data-help="analytics-recommended" aria-labelledby="recs"><SectionHeader id="recs" title="Recommended next" description="Chosen by documented rules from weak topics, unresolved mistakes, due revisions and topics ready for harder work. Each line says why." />
            <RecommendedCards model={model} />
          </section>

          <section data-help="analytics-by-topic" aria-labelledby="bytopic"><SectionHeader id="bytopic" title="By topic" description="Time per curriculum topic (SQL topics and Python categories); solved counts and strength come from the topic model." />
            <div className="overflow-x-auto rounded-card border border-surface-border">
              <table className="w-full min-w-[34rem] text-left text-sm">
                <caption className="sr-only">Practice time and results by topic</caption>
                <thead className="bg-surface-overlay text-xs text-ink-faint"><tr>
                  <th scope="col" className="px-3 py-2 font-medium">Topic</th><th scope="col" className="px-3 py-2 font-medium">Solved</th>
                  <th scope="col" className="px-3 py-2 font-medium">Sessions</th><th scope="col" className="px-3 py-2 font-medium">Time</th>
                  <th scope="col" className="px-3 py-2 font-medium">Avg solve</th><th scope="col" className="px-3 py-2 font-medium">Strength</th>
                </tr></thead>
                <tbody>
                  {calc.rows.map((r) => {
                    const m = stateOf.get(`${r.kind}:${r.topic}`);
                    return (
                    <tr key={`${r.kind}:${r.topic}`} className="border-t border-surface-border">
                      <th scope="row" className="px-3 py-2 font-medium text-ink">{r.label} <span className="text-xs font-normal text-ink-faint">{r.kind === "sql" ? "SQL" : "Python"}</span></th>
                      <td className="px-3 py-2 tabular-nums">{m ? `${m.signals.solved}/${m.signals.items}` : `${r.solved}/${r.total}`}</td>
                      <td className="px-3 py-2 tabular-nums">{r.sessions || "—"}</td>
                      <td className="px-3 py-2 tabular-nums">{r.activeSec ? formatDuration(r.activeSec) : "—"}</td>
                      <td className="px-3 py-2 tabular-nums">{n(r.avgSolveSec, formatDuration)}</td>
                      <td className="px-3 py-2">{m ? <Badge tone="neutral">{STATE_LABEL[m.state]}</Badge> : "—"}</td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-ink-faint">Solves from before the timer existed count toward "Solved" and strength but have no recorded time.</p>
          </section>
          <p className="text-xs text-ink-faint">Looking for solved-question totals, XP and reports? See <Link to="/progress" className="text-ink hover:underline">Progress</Link>.</p>
        </div>
      )}
    </Container>
  );
}
