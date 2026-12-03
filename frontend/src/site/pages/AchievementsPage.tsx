import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Code2, Database, FileCode2, Flame, FolderCheck, ListChecks, Lock, Medal, Terminal, Timer, Trophy, Workflow, type LucideIcon } from "lucide-react";
import { usePage } from "../SiteApp";
import { ButtonLink, Container, PageHeader, ProgressBar, SectionHeader } from "../components/ui";
import { RowCount } from "../components/ledger";
import { Seo } from "../lib/seo";
import { LEVELS, XP, weekStartOf } from "../lib/gamification";
import { useGamification } from "../lib/useGamification";
import { dayOffset } from "../lib/learnerDay";

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const EVENT_LABEL: Record<string, string> = {
  sql: "SQL question solved", python: "Python exercise passed", lesson: "Lesson exercise passed", scenario: "Business scenario solved",
  note: "Note read", card: "Flashcard reviewed", task: "Project task passed", project: "Project completed", mock: "Mock interview",
  track: "Track completed", day: "Daily activity bonus", achievement: "Achievement unlocked", mission: "Mission completed",
};

/** Only the icons achievement definitions use, so the bundle doesn't pull in the whole set. */
const ICONS: Record<string, LucideIcon> = { Terminal, Database, ListChecks, Trophy, FileCode2, Code2, FolderCheck, Flame, Workflow, Timer, Medal };
function Icon({ name, className }: { name: string; className?: string }) {
  const C = ICONS[name] ?? Trophy;
  return <C className={className} aria-hidden />;
}

/** Time until the learner's next local midnight (their day, see Settings), refreshed each minute. */
function useResetIn() {
  const [s, setS] = useState("");
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const off = dayOffset() * 60_000;
      const next = (Math.floor((now.getTime() + off) / 86_400_000) + 1) * 86_400_000 - off;
      const m = Math.max(0, Math.round((next - now.getTime()) / 60_000));
      setS(`${Math.floor(m / 60)}h ${m % 60}m`);
    };
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, []);
  return s;
}

export function AchievementsPage() {
  const { data } = usePage();
  const g = useGamification(data.projectTasks);
  const resetIn = useResetIn();
  const daily = g.missions.filter((m) => m.period === "day");
  const weekly = g.missions.filter((m) => m.period === "week");
  const unlocked = g.achievements.filter((a) => a.unlocked).length;
  // Five weeks ending this week, Monday first.
  const start = addDays(weekStartOf(g.today), -28);
  const cal = Array.from({ length: 35 }, (_, i) => addDays(start, i));
  const active = new Set(g.days);

  return (
    <Container>
      <Seo title="Achievements, XP and missions" description="Your DataForge level, XP, learning streak, daily and weekly missions and achievements, earned from real practice." path="/achievements" noindex />
      <PageHeader eyebrow="Dashboard" title="Achievements & missions"
        intro={g.source === "account" ? "Earned on your account. XP is awarded by the server from your synced progress, once per action." : "Earned in this browser. Sign in to keep your XP across devices and appear on the leaderboard."} />

      {g.mounted && g.streak > 0 && !g.activeToday && (
        <p role="status" className="mb-6 flex flex-wrap items-center gap-2 border-l-2 border-warn bg-warn-dim px-4 py-3 text-sm text-ink">
          <Flame className="h-4 w-4 text-warn" aria-hidden /> Do one learning action today to keep your {g.streak}-day streak. One missed day does not break it; two in a row do.
          <Link to="/questions" className="ml-auto font-semibold text-ink underline underline-offset-2">Practice now</Link>
        </p>
      )}

      <section aria-label="Level" className="rule-heavy grid gap-x-10 gap-y-6 py-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div>
          <p className="schema-eyebrow"><span data-part="mark">level.index</span><span data-part="type">int</span></p>
          <div className="mt-2 flex items-baseline gap-4">
            <span className="font-mono text-figure tabular-nums text-ink" aria-hidden>{g.level.index + 1}</span>
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-bold text-ink"><span className="sr-only">Level {g.level.index + 1}: </span>{g.level.name}</h2>
              <p className="text-sm text-ink-muted">{g.mounted ? `${g.xp.toLocaleString()} XP` : "—"}{g.level.next ? ` · ${g.level.toNext} XP to ${g.level.next.name}` : " · top level reached"}</p>
            </div>
          </div>
          <ProgressBar className="mt-4" value={g.mounted ? Math.round(g.level.share * 100) : 0} max={100} label="Progress to next level" />
          <ol className="mt-4 flex flex-wrap gap-x-5 gap-y-1 font-mono text-xs" aria-label="Levels">
            {LEVELS.map((l, i) => {
              const state = i < g.level.index ? "reached" : i === g.level.index ? "current" : "ahead";
              return (
                <li key={l.name} className={state === "current" ? "font-bold text-ink" : state === "reached" ? "text-ink-muted" : "text-ink-faint"}>
                  <span aria-hidden>{state === "reached" ? "✓ " : state === "current" ? "▸ " : ""}</span>{l.name} {l.min}<span className="sr-only"> ({state})</span>
                </li>
              );
            })}
          </ol>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 self-start border-t border-surface-border pt-4 lg:grid-cols-1 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          <div>
            <dt className="font-mono text-xs uppercase tracking-wider text-ink-muted">Current streak</dt>
            <dd className="font-mono text-2xl font-bold tabular-nums text-ink">{g.mounted ? `${g.streak} day${g.streak === 1 ? "" : "s"}` : "—"}</dd>
            <dd className="text-xs text-ink-faint">{g.mounted ? `Longest: ${g.longest} day${g.longest === 1 ? "" : "s"}` : ""}</dd>
          </div>
          <div>
            <dt className="font-mono text-xs uppercase tracking-wider text-ink-muted">This week</dt>
            <dd className="font-mono text-2xl font-bold tabular-nums text-ink">{g.mounted ? `${g.weekXp} XP` : "—"}</dd>
            <dd className="text-xs text-ink-faint">{g.weekRank ? `#${g.weekRank} on the weekly leaderboard` : g.source === "account" ? "Make your profile public to be ranked" : `${g.monthXp} XP this month`}</dd>
          </div>
        </dl>
      </section>

      <div className="grid gap-x-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="ach-daily" className="rule-heavy py-6">
          <h2 id="ach-daily" className="font-display text-h2 text-ink">Daily missions</h2>
          <p className="mb-4 mt-0.5 text-sm text-ink-muted">{`Reset at your local midnight${resetIn ? ` · in ${resetIn}` : ""}`}</p>
          <ul>
            {daily.map((m) => (
              <li key={m.id} className="rule-b-row py-3 first:pt-0">
                <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                  <span className={`flex items-center gap-2 ${m.done ? "text-success" : "text-ink"}`}>{m.done ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <span className="h-4 w-4 border border-[color:var(--color-border-strong)]" aria-hidden />}{m.label}{m.done && <span className="sr-only"> (done)</span>}</span>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-ink-muted">{g.mounted ? m.value : 0}/{m.target} · +{m.xp} XP</span>
                </div>
                <ProgressBar value={g.mounted ? m.value : 0} max={m.target} label={m.label} tone={m.done ? "success" : "accent"} />
              </li>
            ))}
          </ul>
          <RowCount count={daily.length} noun="mission" className="mt-3" />
        </section>
        <section aria-labelledby="ach-weekly" className="rule-heavy py-6">
          <h2 id="ach-weekly" className="font-display text-h2 text-ink">This week</h2>
          <p className="mb-4 mt-0.5 text-sm text-ink-muted">Weekly missions reset on Monday (your day)</p>
          <ul>
            {weekly.map((m) => (
              <li key={m.id} className="rule-b-row py-3 first:pt-0">
                <div className="mb-1.5 flex justify-between gap-2 text-sm"><span className={m.done ? "text-success" : "text-ink"}>{m.label}{m.done && <span className="sr-only"> (done)</span>}</span><span className="shrink-0 font-mono text-xs tabular-nums text-ink-muted">{g.mounted ? m.value : 0}/{m.target} · +{m.xp}</span></div>
                <ProgressBar value={g.mounted ? m.value : 0} max={m.target} label={m.label} tone={m.done ? "success" : "secondary"} />
              </li>
            ))}
          </ul>
          <RowCount count={weekly.length} noun="mission" className="mt-3" />
          <p className="mt-2 text-xs text-ink-muted">{g.mounted ? `${weekly.filter((m) => m.done).length} of ${weekly.length} weekly and ${daily.filter((m) => m.done).length} of ${daily.length} daily missions done.` : ""}</p>
        </section>
      </div>

      <section aria-labelledby="ach-cal" className="rule-heavy py-6">
        <h2 id="ach-cal" className="font-display text-h2 text-ink">Activity calendar</h2>
        <p className="mb-4 mt-0.5 text-sm text-ink-muted">Days with at least one learning action, last five weeks. A tick marks an active day.</p>
        <div className="grid grid-cols-7 gap-1 sm:max-w-md" role="grid" aria-label="Activity calendar">
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className="text-center font-mono text-[11px] text-ink-faint" aria-hidden>{d}</span>)}
          {cal.map((d) => {
            const on = g.mounted && active.has(d);
            const future = g.mounted && d > g.today;
            return (
              <span key={d} role="gridcell" aria-label={`${d}: ${on ? "active" : "no activity"}`} title={d}
                className={`flex aspect-square items-center justify-center font-mono text-xs font-bold ${on ? "bg-accent text-on-accent" : future ? "border border-dashed border-surface-border" : "bg-surface-soft"} ${d === g.today ? "ring-2 ring-ink ring-offset-1 ring-offset-surface" : ""}`}><span aria-hidden>{on ? "✓" : ""}</span></span>
            );
          })}
        </div>
      </section>

      <section className="rule-heavy py-6" aria-labelledby="ach">
        <SectionHeader id="ach" title={`Achievements (${g.mounted ? unlocked : 0}/${g.achievements.length})`} description="Each unlocks once and adds its XP reward" />
        <ul>
          {g.achievements.map((a) => {
            const on = g.mounted && a.unlocked;
            return (
              <li key={a.id} className="rule-b-row grid grid-cols-[1.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-0.5 py-3 sm:grid-cols-[1.5rem_minmax(0,1fr)_11rem]">
                <span className={`mt-0.5 ${on ? "text-ink" : "text-ink-faint"}`}>
                  {on ? <Icon name={a.icon} className="h-5 w-5" /> : <Lock className="h-4 w-4" aria-hidden />}
                </span>
                <div className="min-w-0">
                  <p className={`font-semibold ${on ? "text-ink" : "text-ink-muted"}`}>{a.name}<span className="sr-only">{on ? " (unlocked)" : " (locked)"}</span></p>
                  <p className="text-sm text-ink-muted">{a.description}</p>
                </div>
                <p className="col-start-2 font-mono text-xs tabular-nums text-ink-faint sm:col-start-3 sm:text-right">
                  +{a.xp} XP<br />{on ? (a.unlockedAt ? `Unlocked ${fmtDate(a.unlockedAt)}` : "Unlocked") : `Locked · ${g.mounted ? Math.min(a.value, a.target) : 0}/${a.target}`}
                </p>
              </li>
            );
          })}
        </ul>
        <RowCount count={g.achievements.length} noun="achievement" className="mt-3" />
      </section>

      <div className="grid gap-x-10 lg:grid-cols-2">
        <section aria-labelledby="ach-xp" className="rule-heavy py-6">
          <h2 id="ach-xp" className="mb-3 font-display text-h2 text-ink">Recent XP</h2>
          {g.mounted && g.recent.length ? (
            <>
              <ul className="text-sm">
                {g.recent.map((e) => (
                  <li key={e.key} className="rule-b-row flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0"><span className="block truncate text-ink">{EVENT_LABEL[e.kind] ?? e.kind}</span><span className="font-mono text-xs text-ink-faint">{fmtDate(e.at)}</span></span>
                    <span className="shrink-0 font-mono font-semibold tabular-nums text-accent">+{e.xp}</span>
                  </li>
                ))}
              </ul>
              <RowCount count={g.recent.length} className="mt-3" />
            </>
          ) : (
            <>
              <p className="text-sm text-ink-muted">No XP yet. Solve a question or read a note to earn your first.</p>
              <RowCount count={0} className="mt-3" />
            </>
          )}
        </section>
        <section aria-labelledby="ach-how" className="rule-heavy py-6">
          <h2 id="ach-how" className="mb-3 font-display text-h2 text-ink">How XP works</h2>
          <ul className="space-y-1 text-sm text-ink-muted">
            <li>SQL question solved in the editor: {XP.sql} XP ({XP.sqlRevealed} if you viewed the solution)</li>
            <li>Python exercise or business scenario: {XP.python} XP · lesson exercise: {XP.lesson} XP</li>
            <li>Note read: {XP.note} XP · flashcard review: {XP.card} XP (up to {XP.cardDailyCap} a day)</li>
            <li>Project task: {XP.task} XP · project completed: {XP.project} XP · track finished: {XP.track} XP</li>
            <li>Mock interview: {XP.mockPassed} XP if you solve {XP.mockPassShare * 100}% or more, else {XP.mockFinished} XP</li>
            <li>First earning action of each day: {XP.day} XP</li>
          </ul>
          <p className="mt-3 text-xs text-ink-faint">Each action pays once. Solves imported from your GitHub history earn no XP. The streak counts every day with a learning action, the same number as on the dashboard and the Daily page; one missed day does not break it, two in a row do. Days follow the timezone set in Settings. For a signed-in account the server awards XP, mission rewards and the 7 and 30-day streak achievements by UTC day and without the missed-day allowance, so those can differ slightly from what you see here.</p>
          <div className="mt-4 flex gap-2"><ButtonLink to="/leaderboard" size="sm" variant="secondary"><Trophy className="h-4 w-4" aria-hidden /> Leaderboard</ButtonLink></div>
        </section>
      </div>
      {g.remoteError && <p role="alert" className="mt-4 text-sm text-danger">Couldn't load account XP ({g.remoteError}). Showing this browser's record.</p>}
    </Container>
  );
}
