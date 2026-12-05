import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import { usePage } from "../SiteApp";
import { Markdown } from "../components/Markdown";
import { InlineMarkdown } from "../components/Markdown";
import { Button, Chip, Container, PageHeader, QuestionCard, Skeleton } from "../components/ui";
import { HeatBar, Rule, SchemaEyebrow } from "../components/ledger";
import { Seo, breadcrumbs, canonical } from "../lib/seo";
import { setDailyGoal, streak, today, useProgress } from "../lib/progress";
import { useGamification } from "../lib/useGamification";
import { useAuth } from "../lib/auth";
import { dueQuestions, practiceNext, topicScores } from "../lib/insights";
import { NOTE_CATEGORIES } from "../lib/learning";
import { dailyChallenge } from "../lib/extras";
import { dayKey } from "../lib/learnerDay";
import type { Lesson, LessonExercise, Question } from "../types";
import { activeMinutes, formatMinutes, subscribeActivity, summarizeMinutes, track } from "../lib/activity";
import { ButtonLink } from "../components/ui";
import { DashStatDeck } from "../components/dash/DashStatDeck";
import { HeatStrip } from "../components/dash/HeatStrip";
import { ConceptLedger, DiffMark, LinkList, MissionLedger, ModulesIndex, NextActions, ProjectsLedger, RevisionLedger, Sheet, SkillLedger } from "../components/dash/DashLedgers";
import { conceptRows, stripWeeks } from "../components/dash/dashModel";
import { dailyResume } from "../lib/dailyResume";
import { useDaily, useMasteredIds } from "../lib/useDaily";
import { dueRevisions } from "../lib/dailyProgress";
import { skillRows } from "../lib/skills";
import { dueStat, nextActions, projectActivity, projectsBeforeMount, revisionSummary } from "../lib/dashboardModel";
import { buildNotebook } from "../lib/mistakes";
import { readStats, type PyStat } from "../lib/pyPractice";
import { getProjectProgress } from "../lib/projects";

const PracticePanel = lazy(() => import("../components/PracticePanel"));

const exerciseKey = (slug: string, i: number) => `${slug}#${i}`;

/**
 * The personal dashboard, set as an instrument panel on a ruled sheet: readings and the activity strip first, then the next
 * action, the skill ledger and the lists, each opened by a heavy rule. It used to live at /learn; /learn is now the learning hub
 * (paths, topics, roadmap) and this component moved here whole, so every dashboard feature and Guide hook is unchanged. The SQL
 * course roadmap that sat under it is now the "Quick start" section of the SQL Developer path.
 */
export function DashboardPage() {
  const { data } = usePage();
  const lessons = data.lessons ?? [];
  const totalEx = lessons.reduce((s, l) => s + l.exercises, 0);

  return (
    <Container>
      <Seo
        title="Your learning dashboard"
        description="Your daily goal, streak, revision queue, skill mastery and what to do next. Everything comes from your own activity."
        path="/dashboard"
        noindex
      />
      <PageHeader
        eyebrow="Dashboard"
        title="Your learning dashboard"
        intro={<>Goals, progress and what to do next, from your own activity. Looking for paths and topics? Open the <Link to="/learn" className="font-medium text-ink underline underline-offset-4 hover:text-ink-muted">learning hub</Link>.{totalEx > 0 && ` The ${lessons.length}-lesson SQL course (${totalEx} graded exercises) is the quick start of the SQL Developer path.`}</>}
      />
      <LearnDashboard />
    </Container>
  );
}

function Exercise({ lesson, ex }: { lesson: Lesson; ex: LessonExercise }) {
  const [open, setOpen] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const progress = useProgress();
  const key = exerciseKey(lesson.slug, ex.index);
  const done = Boolean(progress.lessons?.[key]);
  const question = {
    number: 0,
    slug: key,
    title: `Exercise ${ex.index + 1}`,
    tables: [],
    referenceQuery: ex.solution,
    sortRequired: Boolean(ex.orderBy),
    orderBy: ex.orderBy,
    starter: `-- Exercise ${ex.index + 1}: ${ex.prompt}\n\n`,
  } as unknown as Question;

  return (
    <section className="chamfer chamfer-edge my-8 border border-surface-border bg-surface-raised p-4" aria-label={`Exercise ${ex.index + 1}`}>
      <p className="flex items-center gap-3 font-mono text-xs uppercase tracking-wider text-ink-muted">
        Exercise {ex.index + 1}
        {done && <span className="inline-flex items-center gap-1 normal-case text-success"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> passed</span>}
      </p>
      <p className="mt-1 text-ink"><InlineMarkdown source={ex.prompt} /></p>
      {ex.orderBy && <p className="mt-1 text-xs text-ink-faint">Row order is checked.</p>}
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        {!open && (
          <Button size="sm" onClick={() => setOpen(true)}>
            Try it
          </Button>
        )}
        <Button size="sm" variant="secondary" onClick={() => setShowSolution((v) => !v)}>
          {showSolution ? "Hide solution" : "Show solution"}
        </Button>
      </div>
      {showSolution && <Markdown source={"```sql\n" + ex.solution + "\n```"} className="mt-3" />}
      {open && (
        <div className="mt-3">
          <Suspense fallback={<Skeleton className="h-[540px]" />}>
            <PracticePanel question={question} lessonKey={key} fresh />
          </Suspense>
        </div>
      )}
    </section>
  );
}

export function LessonPage() {
  const { data } = usePage();
  const l = data.lesson!;
  useEffect(() => track("lesson_opened", `lesson:${l.slug}`), [l.slug]);
  const all = data.lessons ?? [];
  const progress = useProgress();
  const path = `/learn/${l.slug}`;
  const pos = all.findIndex((x) => x.slug === l.slug);
  const prev = all[pos - 1];
  const next = all[pos + 1];
  const related = l.related.map((s) => data.index.find((q) => q.slug === s)).filter(Boolean);

  const jsonLd = [
    breadcrumbs([
      { name: "Home", path: "/" },
      { name: "Learn SQL", path: "/learn/path/sql-developer" },
      { name: l.title, path },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      headline: l.title,
      description: l.description,
      url: canonical(path),
      proficiencyLevel: l.level,
      isPartOf: { "@type": "Course", name: "Learn SQL from scratch", url: canonical("/learn/path/sql-developer") },
      inLanguage: "en",
    },
  ];

  return (
    <Container className="pt-6">
      <Seo title={`${l.title} — Lesson ${l.order}`} description={l.description} path={path} type="article" jsonLd={jsonLd} />
      <nav aria-label="Breadcrumb" className="text-sm text-ink-faint">
        <Link to="/learn/path/sql-developer" className="hover:text-ink">Learn SQL</Link> · Lesson {l.order} of {all.length}
      </nav>
      <article className="mt-3 max-w-3xl">
        <div className="flex flex-wrap items-center gap-2">
          <Chip>{l.level}</Chip>
        </div>
        <h1 className="mt-2 font-display text-h1 text-ink">{l.title}</h1>
        {l.segments.map((s, i) =>
          s.kind === "md" ? <Markdown key={i} source={s.text} className="mt-6" /> : <Exercise key={i} lesson={l} ex={s.exercise} />,
        )}
        {related.length > 0 && (
          <>
            <h2 className="mt-10 font-display text-xl font-bold text-ink">Practice questions</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {related.map((q) => q && <QuestionCard key={q.slug} q={q} solved={!!progress.questions[q.number]?.solvedAt} />)}
            </div>
          </>
        )}
        <p className="mt-8 text-sm text-ink-muted">
          Visual notes: <Link to="/visual-notes/subject/sql" className="font-medium text-ink underline underline-offset-4 hover:text-ink-muted">SQL at a glance</Link>
          {related.map((q) => q && <span key={q.slug}> · <Link to={`/visual-notes/sql/${q.slug}`} className="text-ink underline underline-offset-4 hover:text-ink-muted">Q{q.number} {q.title}</Link></span>)}
        </p>
        <nav className="mt-10 flex justify-between gap-4 border-t border-surface-border pt-6 text-sm" aria-label="Lessons">
          {prev ? (
            <Link to={`/learn/${prev.slug}`} className="inline-flex items-center gap-1 text-ink underline underline-offset-4 hover:text-ink-muted"><ChevronLeft className="h-4 w-4" aria-hidden /> {prev.title}</Link>
          ) : <span />}
          {next && (
            <Link to={`/learn/${next.slug}`} className="inline-flex items-center gap-1 text-ink underline underline-offset-4 hover:text-ink-muted">{next.title} <ChevronRight className="h-4 w-4" aria-hidden /></Link>
          )}
        </nav>
      </article>
    </Container>
  );
}

const MODULES = [
  { to: "/notes", label: "Theory notes", desc: "Every topic, beginner to expert" },
  { to: "/mindmaps", label: "Mind maps", desc: "See how concepts connect" },
  { to: "/patterns", label: "Patterns", desc: "Reusable interview solutions" },
  { to: "/shortcuts", label: "Shortcuts", desc: "Searchable syntax reference" },
  { to: "/review", label: "Revision", desc: "Spaced-repetition queue" },
  { to: "/mock-interview", label: "Assessment", desc: "Timed mock interview" },
];

const bookmarkLink = (key: string, notes: { slug: string; title: string }[], patterns: { slug: string; title: string }[], maps: { slug: string; title: string }[]) => {
  const [kind, slug] = key.split(":");
  if (kind === "note") return { path: `/notes/${slug}`, title: notes.find((n) => n.slug === slug)?.title ?? slug, kind: "note" };
  if (kind === "pattern") return { path: `/patterns/${slug}`, title: patterns.find((n) => n.slug === slug)?.title ?? slug, kind: "pattern" };
  if (kind === "map") return { path: `/mindmaps/${slug}`, title: maps.find((n) => n.slug === slug)?.title ?? slug, kind: "mind map" };
  return null;
};

/** Today's SQL question and Python problem, as two ruled rows (the same picker the Home and Progress cards use). */
function ChallengeLedger({ day }: { day: string | null }) {
  const { data } = usePage();
  const progress = useProgress();
  if (!day) return null;
  const c = dailyChallenge(day, data.index, data.exercises ?? []);
  const sqlDone = c.sql ? dayKey(progress.questions[c.sql.number]?.solvedAt ?? "") === day : false;
  const pyAt = c.python ? progress.lessons?.[`py:${c.python.slug}`] : undefined;
  const pyDone = dayKey(pyAt ?? "") === day;
  const rows = [
    c.sql && { kind: "SQL", title: `Q${c.sql.number} ${c.sql.title}`, path: `/questions/${c.sql.slug}`, level: c.sql.difficulty, done: sqlDone },
    c.python && { kind: "Python", title: `${c.python.code} ${c.python.title}`, path: `/practice/python/${c.python.slug}`, level: c.python.difficulty, done: pyDone },
  ].filter((r) => !!r);
  return (
    <Sheet id="daily" title="Today's challenges" note={`${day} · ${c.level} day · new at your midnight`}>
      <ul className="df-rows">
        {rows.map((r) => (
          <li key={r.kind}>
            <Link to={r.path} className="df-linkrow">
              <span className="df-linkrow__title"><span className="mr-3 font-mono text-xs font-normal text-ink-faint">{r.kind}</span>{r.title}</span>
              <span className="df-linkrow__aside inline-flex items-center gap-3"><DiffMark level={r.level} />{r.done ? <span className="text-success">✓ done today</span> : null}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/** Practice picked from the weakest topics (the same picker the Review and Progress pages use). */
function PracticeLedger() {
  const { data } = usePage();
  const progress = useProgress();
  const picks = practiceNext(data.index, data.topics, progress);
  const weakest = topicScores(data.index, data.topics, progress).filter((s) => s.attempts > 0 && s.solved < s.total).sort((a, b) => b.weakness - a.weakness)[0];
  if (!picks.length) return null;
  return (
    <Sheet id="practice-next" title="Practice your weak spots" note={weakest ? `Picked from your weakest topics: ${weakest.label} needs the most work.` : "A starting mix across topics."}>
      <ul className="df-rows">
        {picks.map((q) => (
          <li key={q.slug}>
            <Link to={`/questions/${q.slug}`} className="df-linkrow">
              <span className="df-linkrow__title"><span className="mr-3 font-mono text-xs font-normal text-ink-faint">Q{q.number}</span>{q.title}</span>
              <span className="df-linkrow__aside inline-flex items-center gap-3"><DiffMark level={q.difficulty} /></span>
              <span className="df-linkrow__sub">{q.topicLabel}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/**
 * Personal dashboard. Every number comes from this visitor's progress record (browser or synced account); a new visitor sees
 * zeros and empty states, never sample data. Values that depend on today's date or localStorage render after mount, so the
 * prerendered HTML is neutral. Streak, solved counts and mastery come from lib/progress.ts, lib/learnerDay.ts and
 * lib/skills.ts; this component only lays them out.
 */
function LearnDashboard() {
  const { data } = usePage();
  const progress = useProgress();
  const { profile } = useAuth();
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => setDay(today()), []);
  const mounted = day !== null;
  const notes = data.notes ?? [];
  const goal = progress.dailyGoal ?? 3;
  const doneToday = day ? progress.dayCounts?.[day] ?? 0 : 0;
  const due = day ? dueQuestions(data.index, progress, day).length : 0;
  const dueCards = day ? Object.values(progress.cards).filter((c) => c.due <= day).length : 0;
  // Next unread note in curriculum order, skipping ones whose prerequisites are unread.
  const nextNotes = notes.filter((n) => !progress.read?.[n.slug] && n.prerequisites.every((p) => progress.read?.[p] || !notes.some((x) => x.slug === p))).slice(0, 3);
  const bookmarks = (progress.bookmarks ?? [])
    .map((k) => bookmarkLink(k, notes, data.patterns ?? [], data.mindmaps ?? []))
    .filter((b) => b !== null)
    .slice(0, 6);

  const g = useGamification(data.projectTasks);
  const days = streak(progress.activeDays);
  const weeks = useMemo(() => (day ? stripWeeks(progress.dayCounts, progress.activeDays, day) : null), [day, progress.dayCounts, progress.activeDays]);
  const sqlSolved = data.index.filter((q) => progress.questions[q.number]?.solvedAt).length;
  const concepts = conceptRows(notes, progress);
  const deNotes = notes.filter((n) => NOTE_CATEGORIES.find((c) => c.slug === n.category)?.group === "de");
  const deRead = deNotes.filter((n) => progress.read?.[n.slug]).length;
  const pyTotal = data.exercises?.length ?? 0;
  const pyDone = Object.keys(progress.lessons ?? {}).filter((k) => k.startsWith("py:")).length;
  const continueItem = progress.recent?.[0];
  const isNew = mounted && g.xp === 0 && !progress.recent?.length;
  const name = profile?.username;
  const [minutes, setMinutes] = useState<string[]>([]);
  useEffect(() => { setMinutes(activeMinutes()); return subscribeActivity(() => setMinutes(activeMinutes())); }, []);
  const time = day ? summarizeMinutes(minutes, day) : null;

  // The dashboard's answers: all derived from progress the app already keeps.
  const dailyView = useDaily();
  const masteredIds = useMasteredIds(dailyView.state);
  const resume = dailyResume(dailyView);
  const [pyStats, setPyStats] = useState<Record<string, PyStat>>({});
  useEffect(() => setPyStats(readStats()), []);
  const notebook = useMemo(() => (mounted && data.index.length ? buildNotebook({ index: data.index, exercises: data.exercises ?? [], progress, pyStats }) : []), [mounted, data.index, data.exercises, progress, pyStats]);
  const dueLessons = day ? dueRevisions(dailyView.state, dailyView.revisions, day) : [];
  // One "due" total for the reading, the action and the revision section.
  const revision = revisionSummary({ dueQuestions: due, dueCards, dueLessons, notebook });
  const dueCard = dueStat(revision);
  const projects = useMemo(() => (mounted ? projectActivity(data.projects ?? [], data.projectTasks ?? [], getProjectProgress) : projectsBeforeMount(data.projects ?? [], data.projectTasks ?? [])), [mounted, data.projects, data.projectTasks]);
  const skills = useMemo(() => skillRows(dailyView.state, masteredIds, {
    sql: { label: "questions solved", value: sqlSolved, max: data.index.length },
    python: { label: "exercises passed", value: pyDone, max: pyTotal },
    engineering: { label: "topics read", value: deRead, max: deNotes.length },
  }), [dailyView.state, masteredIds, sqlSolved, data.index.length, pyDone, pyTotal, deRead, deNotes.length]);
  const actions = nextActions({
    resume, dueQuestions: due, dueCards, dueLessons, notebook,
    project: projects.current[0] ? { title: projects.current[0].meta.title, slug: projects.current[0].meta.slug, percent: projects.current[0].total ? Math.round((100 * projects.current[0].passed) / projects.current[0].total) : 0 } : null,
    suggestedProject: projects.next ? { title: projects.next.title, slug: projects.next.slug, level: projects.next.level } : null,
  });
  const unlocked = g.achievements.filter((x) => x.unlocked).sort((x, y) => (y.unlockedAt ?? "").localeCompare(x.unlockedAt ?? "")).slice(0, 4);

  return (
    <div className="pb-16">
      <div className="grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <section data-help="learn-hero" aria-labelledby="welcome">
          <Rule weight="heavy" />
          <div className="pt-3">
            <SchemaEyebrow table="learner" column="today" type="actions" />
            <h2 id="welcome" className="mt-3 font-display text-xl font-bold text-ink">
              {name ? `Welcome back, ${name}` : isNew ? "Welcome to DataForge" : "Welcome back"}
            </h2>
            <p className="mt-1 max-w-xl text-sm text-ink-muted">
              {mounted && days > 0 ? `${days}-day streak. ` : ""}
              {isNew
                ? "Start with a lesson or a first SQL question. Your goal, streak and progress fill in from what you actually do."
                : "Everything below comes from your own activity on this device" + (name ? " and your synced account." : ".")}
            </p>
            <p className="df-bigfig mt-6" aria-label={mounted ? `${doneToday} of ${goal} learning actions today` : "Today's learning actions"}>
              <span aria-hidden="true">{mounted ? doneToday : "—"}<small>/{goal}</small></span>
            </p>
            <p className="mt-2 font-mono text-xs text-ink-muted">learning actions today · goal {goal}</p>
            <HeatBar className="mt-3 max-w-md" value={mounted ? doneToday : 0} max={goal} label="Today's goal" />
            <label data-help="learn-goal" className="mt-4 flex items-center gap-3 text-sm text-ink-muted">
              Target
              <select value={goal} onChange={(e) => setDailyGoal(Number(e.target.value))} className="min-h-[36px] border border-[color:var(--color-border-strong)] bg-surface px-2 py-1 font-mono text-sm text-ink">
                {[1, 2, 3, 5, 8, 10].map((n) => <option key={n} value={n}>{n} a day</option>)}
              </select>
              <span className="text-xs text-ink-faint">Solves, reviews, notes and exercises</span>
            </label>
            <div className="mt-6 flex flex-wrap gap-2">
              {continueItem ? (
                <ButtonLink to={continueItem.path}>Continue: {continueItem.title.length > 32 ? `${continueItem.title.slice(0, 32)}…` : continueItem.title}</ButtonLink>
              ) : (
                <ButtonLink to={data.lessons?.[0] ? `/learn/${data.lessons[0].slug}` : "/questions"}>Start the first lesson</ButtonLink>
              )}
              <ButtonLink to="/questions" variant="secondary">Practice SQL</ButtonLink>
              {!name && <ButtonLink to="/signup?next=/learn" variant="ghost">Sync across devices</ButtonLink>}
            </div>
          </div>
        </section>

        <section aria-labelledby="readings">
          <Rule weight="heavy" />
          <h2 id="readings" className="df-sheet__title pt-3">Your readings</h2>
          <div className="mt-3">
            <DashStatDeck mounted={mounted} streakDays={days} longest={g.longest} xp={g.xp} level={g.level} due={dueCard} sqlSolved={sqlSolved} sqlTotal={data.index.length}
              programme={{ done: resume.stats.completed, total: resume.stats.total }} />
          </div>
        </section>
      </div>

      <Sheet id="activity" title="Activity: this week and the 25 before" aside={<SchemaEyebrow table="progress" column="dayCounts" type="int[]" />}
        note={time ? <span title="Minutes with keyboard, mouse or touch activity in a focused tab; idle time is not counted">Active time: <span className="font-mono font-semibold text-ink">{formatMinutes(time.todayMin)}</span> today · {formatMinutes(time.weekMin)} this week · {formatMinutes(time.totalMin)} total on this device</span> : "Learning actions per day, one bar a day"}>
        <HeatStrip weeks={weeks} today={day} />
      </Sheet>

      <NextActions actions={actions} />

      <p className="mt-6 text-sm"><Link to="/study-notes" className="font-semibold text-ink underline underline-offset-4 hover:text-ink-muted">Visual study notes</Link> <span className="text-ink-muted">· turn what you have solved into a PDF study guide</span></p>

      <ChallengeLedger day={day} />

      <SkillLedger rows={skills} />

      <RevisionLedger summary={revision} />

      <div data-help="learn-queue" className="df-grid grid gap-x-12 gap-y-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,3fr)]">
        <LinkList id="recommended-next" title="Recommended next" noun="note" empty={<>You've read every note. Try a <Link to="/mock-interview" className="text-ink underline underline-offset-4">mock interview</Link>.</>}
          items={nextNotes.map((n) => ({ key: n.slug, to: `/notes/${n.slug}`, title: n.title, aside: `${n.minutes} min`, sub: n.difficulty }))} />
        <ProjectsLedger activity={projects} />
        <LinkList id="bookmarks" title="Bookmarks" noun="bookmark" empty="Bookmark notes, patterns and mind maps to find them here."
          items={mounted ? bookmarks.map((b) => ({ key: b.path, to: b.path, title: b.title, aside: b.kind })) : []} />
      </div>

      <div className="df-grid grid gap-x-12 gap-y-14 lg:grid-cols-2">
        <LinkList id="achievements" title="Achievements" noun="achievement" aside={<Link to="/achievements" className="font-mono text-xs font-semibold text-ink underline underline-offset-4 hover:text-ink-muted">All</Link>}
          empty={<>No achievements yet. Your first solved question unlocks "First SQL Query".</>}
          items={mounted ? unlocked.map((m) => ({ key: m.id, to: "/achievements", title: m.name, aside: `+${m.xp} XP` })) : []} />
        <MissionLedger missions={g.missions.filter((m) => m.period === "day").slice(0, 4)} mounted={mounted}
          note={g.weekRank ? `#${g.weekRank} this week · ${g.weekXp} XP` : `${mounted ? g.weekXp : 0} XP this week`}
          aside={<Link to="/achievements" className="font-mono text-xs font-semibold text-ink underline underline-offset-4 hover:text-ink-muted">All missions</Link>} />
      </div>

      <ConceptLedger concepts={concepts} mounted={mounted} />

      <ModulesIndex modules={MODULES} />

      <PracticeLedger />
    </div>
  );
}
