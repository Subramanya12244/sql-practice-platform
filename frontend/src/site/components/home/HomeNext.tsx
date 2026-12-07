import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { usePage } from "../../SiteApp";
import { ButtonLink, ProgressBar } from "../ui";
import { RowCount, RowGutter, SchemaEyebrow, Tally, heatLevel } from "../ledger";
import { DrawRule, HomeHead } from "./HomeParts";
import { DailyResume } from "./HomeSections";
import { dayKey, today, useProgress } from "../../lib/progress";
import { readStats, type PyStat } from "../../lib/pyPractice";
import { dailyChallenge } from "../../lib/extras";
import { projectActivity } from "../../lib/dashboardModel";
import { getProjectProgress } from "../../lib/projects";
import type { DailyView } from "../../lib/useDaily";
import type { ContinueTarget } from "../../lib/continueTarget";
import { GOALS, firstStep, goalById, type GoalId } from "../../lib/learnerGoal";
import {
  getActiveProject, getFrequentMistakes, getOverallProgressSummary, getRecentCompletions, getRecommendedNextPython, getRecommendedNextSql, weekActivity,
} from "../../lib/dashboard";
import "./home.css";

/** One line of the work queue: a real key in the margin, what it is, what to do. No card, no icon. */
function QueueRow({ keyText, kind, title, children, action }: { keyText: string; kind: ReactNode; title: string; children?: ReactNode; action: ReactNode }) {
  return (
    <article className="hm-q">
      <RowGutter value={keyText} width={6} className="hm-q__key" />
      <div className="hm-q__body">
        {kind}
        <h3 className="hm-q__title">{title}</h3>
        {children}
      </div>
      <div className="hm-q__act">{action}</div>
    </article>
  );
}

/**
 * What to do next, read from the learner's own progress. A new learner is shown where to start; a returning one sees the lesson to
 * resume, the next SQL and Python items, the active project, today's challenges, a seven-day strip and the mistakes worth another look.
 * Everything that depends on the visitor or the day is read after mount (the prerendered page has none), so server and first client
 * render match. Laid out as a ruled queue beside a narrow side ledger; nothing is a card.
 */
export function HomeNext({ dailyView, started, cont, goal, onGoal }: { dailyView: DailyView; started: boolean; cont?: ContinueTarget | null; goal?: GoalId | null; onGoal?: (id: GoalId | null) => void }) {
  const { data } = usePage();
  const progress = useProgress();
  const [stats, setStats] = useState<Record<string, PyStat>>({});
  const [day, setDay] = useState<string | null>(null);
  const [completedProjects, setCompletedProjects] = useState(0);
  useEffect(() => { setStats(readStats()); setDay(today()); }, []);
  useEffect(() => {
    setCompletedProjects(projectActivity(data.projects ?? [], data.projectTasks ?? [], getProjectProgress).completed.length);
  }, [data.projects, data.projectTasks]);

  const pyCount = data.exercises?.length ?? 0;
  const recSql = getRecommendedNextSql(data.index, progress);
  const recPy = getRecommendedNextPython(data.exercises ?? [], progress, stats);
  const activeProj = getActiveProject(data.projects ?? [], (data.projectTasks ?? []) as never);
  const mistakes = getFrequentMistakes(progress);
  const recent = getRecentCompletions(progress, data.index, data.exercises ?? []);
  // A fixed placeholder week keeps the server and first client render equal until the learner's day is known.
  const week = weekActivity(progress, day ?? "2000-01-07");
  const weekMax = Math.max(1, ...week.map((d) => d.count));
  const weekTotal = week.reduce((s, d) => s + d.count, 0);
  const summary = getOverallProgressSummary(progress, data.index.length, pyCount, data.projects?.length ?? 0, completedProjects);
  const returning = summary.hasActivity || started;

  const challenge = day ? dailyChallenge(day, data.index, data.exercises ?? []) : null;
  const sqlDoneToday = challenge?.sql ? dayKey(progress.questions[challenge.sql.number]?.solvedAt ?? "") === day : false;
  const pyDoneToday = challenge?.python ? dayKey(progress.lessons?.[`py:${challenge.python.slug}`] ?? "") === day : false;

  return (
    <section aria-labelledby="continue-learning" className="hm-section hm-next">
      <div className="hm-wrap">
        <DrawRule />
        <HomeHead
          id="continue-learning"
          eyebrow={<SchemaEyebrow>{returning ? "welcome back" : "your next steps"}</SchemaEyebrow>}
          title={returning ? "Continue your learning" : "Where to start"}
          intro={
            <span className="hm-summary">
              {summary.streakDays > 0 && <span>streak <b>{summary.streakDays}</b> {summary.streakDays === 1 ? "day" : "days"}</span>}
              <span>sql <b>{summary.sqlSolved}</b> / {summary.sqlTotal}</span>
              <span>python <b>{summary.pyPassed}</b> / {summary.pyTotal}</span>
              {returning && <Link to="/dashboard" className="hm-link">Your dashboard</Link>}
            </span>
          }
        />
        <div className="hm-grid hm-next__grid">
          <div className="hm-next__queue">
            {/* B-09: the newest unfinished activity, when it is not the Daily lesson (which has its own row just below). */}
            {cont && cont.kind !== "daily" && (
              <QueueRow
                keyText="resume"
                kind={<SchemaEyebrow as="p" table="continue" column={cont.kind} type={cont.label.toLowerCase()} />}
                title={cont.title}
                action={<ButtonLink to={cont.href} size="sm">Continue</ButtonLink>}
              >
                <p className="hm-q__text">{cont.kind === "reading" ? "The last page you read." : "Where you left off: not finished yet."}</p>
              </QueueRow>
            )}

            {/* B-08: a new learner picks a goal in one step; the first step follows it. A returning learner resumes the programme. */}
            {returning ? <DailyResume view={dailyView} /> : <StartHere goal={goal ?? null} onGoal={onGoal} />}

            {recSql && (
              <QueueRow
                keyText={`Q${recSql.question.number}`}
                kind={<SchemaEyebrow as="p" table="next" column="sql" type={recSql.reason === "resume" ? "in progress" : "next in track"} />}
                title={recSql.question.title}
                action={<ButtonLink to={`/questions/${recSql.question.slug}`} size="sm">{recSql.reason === "resume" ? "Resume Attempt" : "Solve Question"}</ButtonLink>}
              >
                <p className="hm-q__text">{recSql.detail}</p>
                <p className="hm-q__meta">{recSql.question.difficulty} · {recSql.question.topicLabel}</p>
              </QueueRow>
            )}

            {recPy && (
              <QueueRow
                keyText={recPy.exercise.code}
                kind={<SchemaEyebrow as="p" table="next" column="python" type={`stage ${recPy.stage}`} />}
                title={recPy.exercise.title}
                action={<ButtonLink to={`/practice/python/${recPy.exercise.slug}`} size="sm" variant="secondary">Open Workspace</ButtonLink>}
              >
                <p className="hm-q__text">{recPy.detail.includes(recPy.stageName) ? recPy.detail : `${recPy.detail} · ${recPy.stageName}`}</p>
                <p className="hm-q__meta">{recPy.exercise.difficulty} · about {recPy.exercise.minutes} min</p>
              </QueueRow>
            )}

            {activeProj && (
              <QueueRow
                keyText="project"
                kind={<SchemaEyebrow as="p" table="next" column="project" type={activeProj.project.level} />}
                title={activeProj.project.title}
                action={<ButtonLink to={`/projects-lab/${activeProj.project.slug}`} size="sm">Continue Project</ButtonLink>}
              >
                <p className="hm-q__text">{activeProj.passedAutomated} of {activeProj.totalAutomated} checks passed ({activeProj.percent}%)</p>
                <ProgressBar className="hm-q__bar" value={activeProj.passedAutomated} max={activeProj.totalAutomated || 1} label="Project checks" tone="accent" />
                {activeProj.pendingTask && <p className="hm-q__meta">Next pending task: {activeProj.pendingTask.title}</p>}
              </QueueRow>
            )}

            {returning && <section aria-labelledby="daily" className="hm-q hm-q--today">
              <RowGutter value={challenge ? challenge.level : "today"} width={6} className="hm-q__key" />
              <div className="hm-q__body">
                <SchemaEyebrow as="p" table="today" column="challenge" type={day ?? "date"} />
                <h3 id="daily" className="hm-q__title">Today's challenges</h3>
                {challenge ? (
                  <ul className="hm-today">
                    {challenge.sql && (
                      <li><Link to={`/questions/${challenge.sql.slug}`}><span>SQL</span><b>Q{challenge.sql.number} {challenge.sql.title}</b><em>{sqlDoneToday ? "done today" : challenge.sql.difficulty}</em></Link></li>
                    )}
                    {challenge.python && (
                      <li><Link to={`/practice/python/${challenge.python.slug}`}><span>Python</span><b>{challenge.python.code} {challenge.python.title}</b><em>{pyDoneToday ? "done today" : challenge.python.difficulty}</em></Link></li>
                    )}
                  </ul>
                ) : <p className="hm-q__text">Loading today's challenges</p>}
              </div>
            </section>}

            {returning && <QueueRow
              keyText="mock"
              kind={<SchemaEyebrow as="p" table="next" column="mock_interview" type="timed" />}
              title="5 questions. One timer. No hints."
              action={<Link to="/mock-interview" className="hm-link">Start a mock interview</Link>}
            >
              <p className="hm-q__text">Simulate a real SQL screen, then review what you missed.</p>
            </QueueRow>}
          </div>

          <aside className="hm-next__side" aria-label="Your week and what to review">
            <div className="hm-side">
              <SchemaEyebrow as="p" table="activity" column="actions" type="last 7 days" />
              <ol className="hm-week" aria-label="Actions per day, last seven days">
                {week.map((d) => {
                  const level = heatLevel(d.count, weekMax);
                  const letter = new Date(`${d.day}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "narrow", timeZone: "UTC" });
                  return (
                    <li key={d.day} title={day ? `${d.day}: ${d.count} action${d.count === 1 ? "" : "s"}` : undefined}>
                      <span className="hm-week__cell" data-l={level} style={{ background: `rgb(var(--heat-${level}))` }}><span className="hm-week__n">{d.count}</span></span>
                      <span className="hm-week__d">{letter}</span>
                    </li>
                  );
                })}
              </ol>
              <p className="hm-side__note">{weekTotal} action{weekTotal === 1 ? "" : "s"} this week. Solves, attempts and test checks save to this browser.</p>
            </div>

            {mistakes.length > 0 && (
              <div className="hm-side">
                <SchemaEyebrow as="p" table="mistakes" column="error_kind" type="count" />
                <p className="hm-side__note">Query patterns that triggered mismatches in your recent submissions.</p>
                <ul className="hm-ledger">
                  {mistakes.map((m) => (
                    <li key={m.errorKind}><code>{m.errorKind}</code><Tally count={m.count} label={`${m.count} times`} /></li>
                  ))}
                </ul>
                <RowCount count={mistakes.length} />
              </div>
            )}

            {recent.length > 0 && (
              <div className="hm-side">
                <SchemaEyebrow as="p" table="solved" column="at" type="date" />
                <ul className="hm-ledger">
                  {recent.map((item) => (
                    <li key={item.slug}>
                      <Link to={item.kind === "sql" ? `/questions/${item.slug}` : `/practice/python/${item.slug}`}><RowGutter value={item.id} width={5} />{item.title}</Link>
                      <time dateTime={item.at}>{new Date(item.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</time>
                    </li>
                  ))}
                </ul>
                <RowCount count={recent.length} />
              </div>
            )}
          </aside>
        </div>
      </div>
    </section>
  );
}

/**
 * B-08: where a new learner starts. One question with four answers (the existing learning paths), no questionnaire. The choice is
 * kept in this browser (lib/learnerGoal.ts) and only changes the recommended first step; nothing is locked. Before a choice the
 * first step is Daily Learning Day 1, as everywhere else on the site.
 */
function StartHere({ goal, onGoal }: { goal: GoalId | null; onGoal?: (id: GoalId | null) => void }) {
  const chosen = goalById(goal);
  const step = firstStep(goal);
  return (
    <section className="hm-q hm-q--daily" aria-labelledby="start-here">
      <RowGutter value="start" width={6} className="hm-q__key" />
      <div className="hm-q__body">
        <SchemaEyebrow as="p" table="next" column="goal" type={chosen ? chosen.label.toLowerCase() : "pick one"} />
        <h3 id="start-here" className="hm-q__title">What are you aiming for?</h3>
        <div className="hm-goals" role="group" aria-label="Your goal">
          {GOALS.map((g) => (
            <button key={g.id} type="button" aria-pressed={goal === g.id} onClick={() => onGoal?.(goal === g.id ? null : g.id)} className="hm-goal chamfer chamfer-sm chamfer-edge" title={g.who}>
              {g.label}
            </button>
          ))}
        </div>
        <p className="hm-q__text">{chosen ? chosen.who : "Pick one to get a recommended first step. You can change it any time, and every page stays open."}</p>
        <p className="hm-q__meta">First step: <span>{step.title}</span></p>
      </div>
      <div className="hm-q__act">
        <ButtonLink to={step.href}>Start here</ButtonLink>
        {chosen ? <Link to={chosen.path} className="hm-link">The {chosen.label.toLowerCase()} path</Link> : <Link to="/learn" className="hm-link">See the four paths</Link>}
      </div>
    </section>
  );
}
