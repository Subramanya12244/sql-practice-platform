import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button, ButtonLink, Skeleton } from "../ui";
import { HeatBar, Rule, SchemaEyebrow } from "../ledger";
import { CONTENT_COUNTS } from "../../lib/contentRegistry";
import { dailyResume } from "../../lib/dailyResume";
import { continueTarget, recommend } from "../../lib/learnPaths";
import type { LearnHubData } from "../../lib/learnLoad";
import type { DailyView } from "../../lib/useDaily";
import { ago } from "./shared";
import "./learn.css";

// Audit A-01/A-11 (decision D1): one source for the Daily figures, and both explained (180-day plan, 270 lessons in all).
const { dailyLessons: LESSONS, dailyPlanDays, dailyCoreDays } = CONTENT_COUNTS;

/** Where the learner left off, and why each suggestion is there. Real activity only: a new learner sees a start prompt. */
function ContinueBlock({ hub, view, mounted }: { hub: LearnHubData; view: DailyView; mounted: boolean }) {
  const resume = useMemo(() => dailyResume(view), [view]);
  const target = useMemo(() => continueTarget({ resume, daily: view.state, progress: view.progress, lessons: hub.lessons }), [resume, view.state, view.progress, hub.lessons]);

  if (!mounted) {
    return (
      <div data-help="hub-continue" aria-label="Continue learning" role="group">
        <Rule weight="heavy" />
        <p className="ln-key mt-3">learner.resume  lesson</p>
        <p className="mt-1 text-sm font-semibold text-ink">Continue learning</p>
        <div aria-busy="true" className="mt-3 space-y-2"><Skeleton className="h-4 w-32" /><Skeleton className="h-6 w-4/5" /><Skeleton className="h-2 w-full" /><Skeleton className="h-10 w-36" /></div>
      </div>
    );
  }

  if (!target) {
    const first = hub.lessons[0];
    return (
      <div data-help="hub-continue" aria-label="Start learning" role="group">
        <Rule weight="heavy" />
        <p className="ln-key mt-3">learner.resume  none</p>
        <h2 className="mt-1 font-display text-xl font-bold text-ink">Pick a starting point</h2>
        <p className="mt-1 text-sm text-ink-muted">Your progress shows up here once you finish a lesson, read a note or solve a question.</p>
        <ul className="mt-4 space-y-2">
          <li><ButtonLink to="/daily/day/1" className="w-full justify-between"><span>Start Day 1: Python from scratch</span><ArrowRight className="h-4 w-4" aria-hidden /></ButtonLink></li>
          {first && <li><ButtonLink to={`/learn/${first.slug}`} variant="secondary" className="w-full justify-between"><span>Learn SQL from SELECT</span><ArrowRight className="h-4 w-4" aria-hidden /></ButtonLink></li>}
          <li><a href="#paths" className="inline-flex min-h-[36px] items-center gap-2 text-sm font-semibold text-ink underline underline-offset-4 hover:text-ink-muted">Not sure? Compare the four paths <ArrowRight className="h-4 w-4" aria-hidden /></a></li>
        </ul>
      </div>
    );
  }

  const { stats } = resume;
  return (
    <div data-help="hub-continue" aria-label="Continue learning" role="group">
      <Rule weight="heavy" />
      <p className="ln-key mt-3">learner.resume  lesson</p>
      <p className="mt-1 text-sm font-semibold text-ink">Continue learning</p>
      <p className="mt-2 font-mono text-xs text-ink-muted"><span className="text-ink">{target.unfinished ? "In progress" : target.where.includes("next") ? "Up next" : "Last opened"}</span> · {target.where} · {ago(target.at)}</p>
      <h2 className="ln-serif mt-2 text-[1.75rem] leading-tight text-ink">{target.title}</h2>
      {stats.total > 0 && (
        <div className="mt-4">
          <div className="mb-1 flex justify-between font-mono text-xs text-ink-muted"><span>Daily Learning</span><span className="tabular-nums">{stats.completed} of {stats.total} lessons completed</span></div>
          <HeatBar value={stats.completed} max={stats.total} label={`Daily Learning: ${stats.completed} of ${stats.total} lessons completed`} />
        </div>
      )}
      <ButtonLink to={target.to} className="mt-4">Continue</ButtonLink>
    </div>
  );
}

function Recommendations({ hub, view, mounted }: { hub: LearnHubData; view: DailyView; mounted: boolean }) {
  const recs = useMemo(() => (mounted ? recommend({ topics: hub.topics, progress: view.progress, resume: dailyResume(view) }) : []), [mounted, hub.topics, view]);
  if (!mounted || recs.length === 0) return null;
  return (
    <section aria-labelledby="recs-heading" data-help="hub-recs" className="mt-8">
      <h3 id="recs-heading" className="ln-key">Recommended for you</h3>
      <ul className="ln-rows mt-2">
        {recs.map((r) => (
          <li key={r.id} className="ln-row">
            <Link to={r.to}>
              <span className="flex items-baseline justify-between gap-3"><span className="ln-row__title min-w-0">{r.title}</span><span aria-hidden="true" className="font-mono text-ink-faint">→</span></span>
              <span className="ln-row__sub">{r.reason}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LearnHero({ hub, view, mounted, onSearch }: { hub: LearnHubData; view: DailyView; mounted: boolean; onSearch: (q: string) => void }) {
  const [q, setQ] = useState("");
  const submit = (e: FormEvent) => { e.preventDefault(); onSearch(q.trim()); };
  return (
    <section aria-labelledby="learn-title" className="ln-hero">
      <div>
        <SchemaEyebrow>Learn</SchemaEyebrow>
        <h1 id="learn-title" className="ln-title mt-5">Learn data skills, in the right order</h1>
        <p className="mt-6 max-w-xl text-lead text-ink-muted">
          Four paths, a topic library and the {dailyPlanDays}-day Daily Learning plan ({dailyCoreDays} common days, then an Analyst or Engineer path: {LESSONS} lessons in all), all tracking the same progress. Pick a path, or look up a single topic.
        </p>
        <form role="search" onSubmit={submit} className="mt-8 flex max-w-xl gap-2" data-help="hub-search">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search topics</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search topics: joins, pandas, Airflow" className="ln-input min-h-[44px]" />
          </label>
          <Button type="submit" className="min-h-[44px]">Search</Button>
        </form>
        <nav aria-label="On this page" className="ln-jump mt-6">
          <span className="ln-key">Jump to</span>
          {[["paths", "Paths"], ["topics", "Topics"], ["roadmap", "Roadmap"], ["practice", "Practice"], ["resources", "Resources"]].map(([id, label]) => (
            <a key={id} href={`#${id}`}>{label}</a>
          ))}
        </nav>
        <ul className="ln-counts mt-8" aria-label="What is in the library">
          <li><strong>{LESSONS}</strong> daily lessons</li>
          <li><strong>{hub.counts.notes}</strong> theory notes</li>
          <li><strong>{hub.counts.exercises}</strong> Python problems</li>
          <li><strong>{hub.counts.projects}</strong> guided projects</li>
        </ul>
      </div>
      <div>
        <ContinueBlock hub={hub} view={view} mounted={mounted} />
        <Recommendations hub={hub} view={view} mounted={mounted} />
      </div>
    </section>
  );
}
