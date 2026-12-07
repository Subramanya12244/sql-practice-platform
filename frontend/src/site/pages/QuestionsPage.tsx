import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search, Shuffle } from "lucide-react";
import { usePage } from "../SiteApp";
import { Container, PageHeader, buttonClass } from "../components/ui";
import { HeatBar, HeatGlyph, Rule, RowCount } from "../components/ledger";
import { DifficultyGlyph } from "../components/practice-motion/Glyphs";
import { CountUp } from "../components/Motion";
import { PracticeQuestionRow, QuestionGrid, TopicProgress } from "../components/practice-motion/QuestionListMotion";
import { applyOverride, overrideKey, useContent } from "../lib/contentOverrides";
import { Seo, breadcrumbs } from "../lib/seo";
import { today, useProgress } from "../lib/progress";
import { useUrlFilter } from "../lib/useUrlFilter";
import { HelpTooltip } from "../help/HelpTooltip";
import { NextQuestionLink } from "../components/learn/WorkspacePractice";

const LEVELS = ["All", "Easy", "Medium", "Hard"] as const;
type Level = (typeof LEVELS)[number];

/** The part of the filter kept in the address (audit C-05): `?topic=<slug>&difficulty=easy|medium|hard&q=<text>`. */
export interface QuestionUrlFilter { topic: string; level: Level; query: string }
const NO_URL_FILTER: QuestionUrlFilter = { topic: "", level: "All", query: "" };
/** Unknown values are ignored (a topic that is not in the index is dropped where it is used), so a stale link never breaks the page. */
export function questionFilterFromSearch(search: string): QuestionUrlFilter {
  const p = new URLSearchParams(search);
  const d = (p.get("difficulty") ?? "").toLowerCase();
  const level = LEVELS.find((l) => l !== "All" && l.toLowerCase() === d) ?? "All";
  return { topic: (p.get("topic") ?? "").trim().toLowerCase(), level, query: p.get("q") ?? "" };
}
export function questionFilterToSearch(f: QuestionUrlFilter): string {
  const p = new URLSearchParams();
  if (f.topic) p.set("topic", f.topic);
  if (f.level !== "All") p.set("difficulty", f.level.toLowerCase());
  if (f.query) p.set("q", f.query);
  const s = p.toString();
  return s ? `?${s}` : "";
}

export function QuestionsPage() {
  const { data } = usePage();
  const progress = useProgress();
  const [urlFilter, setUrlFilter] = useUrlFilter(NO_URL_FILTER, questionFilterFromSearch, questionFilterToSearch);
  const { query, level } = urlFilter;
  const setQuery = (v: string) => setUrlFilter({ ...urlFilter, query: v });
  const setLevel = (v: Level) => setUrlFilter({ ...urlFilter, level: v });
  const topicFilter = data.topics.find((t) => t.slug === urlFilter.topic);
  const [trapsOnly, setTrapsOnly] = useState(false);
  const [unsolvedOnly, setUnsolvedOnly] = useState(false);
  // Tried at least once (a graded submit) and not solved yet (audit C-06).
  const [triedOnly, setTriedOnly] = useState(false);
  const navigate = useNavigate();
  const content = useContent();
  // Admin overrides (migration 010): disabled questions leave the lists; title/difficulty edits apply.
  const index = useMemo(() => data.index.flatMap((q) => applyOverride(q, content.overrides.get(overrideKey("sql", q.number))) ?? []), [data.index, content.overrides]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return index.filter((item) => {
      if (level !== "All") {
        const hard = ["Hard", "Advanced", "Expert"].includes(item.difficulty);
        if (level === "Hard" ? !hard : item.difficulty !== level) return false;
      }
      if (topicFilter && item.topic !== topicFilter.slug) return false;
      if (trapsOnly && !item.hadMistakes) return false;
      if (unsolvedOnly && progress.questions[item.number]?.solvedAt) return false;
      if (triedOnly && !(progress.questions[item.number]?.attempts && !progress.questions[item.number]?.solvedAt)) return false;
      if (!q) return true;
      return [item.title, item.topicLabel, ...item.concepts].join(" ").toLowerCase().includes(q) || `q${item.number}` === q;
    });
  }, [index, query, level, topicFilter, trapsOnly, unsolvedOnly, triedOnly, progress.questions]);

  const filtering = query || level !== "All" || topicFilter || trapsOnly || unsolvedOnly || triedOnly;
  const isSolved = (n: number) => Boolean(progress.questions[n]?.solvedAt);
  const isTried = (n: number) => Boolean(progress.questions[n]?.attempts) && !isSolved(n);
  const day = today();
  const isDue = (n: number) => { const r = progress.revision?.[`sql:${n}`]; return Boolean(r && r.due <= day); };
  const doneIn = (topic: string) => index.filter((q) => q.topic === topic && isSolved(q.number)).length;
  const totalIn = (topic: string) => index.filter((q) => q.topic === topic).length;
  const solvedTotal = data.index.filter((q) => isSolved(q.number)).length;
  const byLevel = (["Easy", "Medium", "Hard"] as const).map((l) => {
    const qs = data.index.filter((q) => (l === "Hard" ? ["Hard", "Advanced", "Expert"].includes(q.difficulty) : q.difficulty === l));
    return { level: l, solved: qs.filter((q) => isSolved(q.number)).length, total: qs.length };
  });

  /** Jump to a random question from the current filter (or all, if nothing matches). */
  const random = () => {
    const pool = filtered.length ? filtered : data.index;
    navigate(`/questions/${pool[Math.floor(Math.random() * pool.length)].slug}`);
  };

  return (
    <Container>
      <Seo
        title={`${data.index.length} SQL Interview Practice Questions (with Solutions)`}
        description="Every SQL practice question in one place: aggregations, GROUP BY, subqueries, CTEs, all join types and set operators on the Northwind database. Free and graded instantly."
        path="/questions"
        jsonLd={[breadcrumbs([{ name: "Home", path: "/" }, { name: "Questions", path: "/questions" }])]}
      />
      <PageHeader
        eyebrow="Practice"
        title="SQL interview questions"
        intro={`${data.index.length} questions grouped by topic. Pick any one — your query runs on a real PostgreSQL copy of Northwind in your browser.`}
      />
      <p className="-mt-4 mb-4 text-sm"><Link to="/study-notes" className="pq-link font-semibold">Download study notes</Link> <span className="text-ink-muted">· PDFs of the questions you've solved, with schema and query-flow diagrams</span></p>

      <NextQuestionLink questions={index} className="-mt-2 mb-4" />

      {/* Progress: figures on a rule, not boxes. The bar is the heat ramp and the number is printed. */}
      <section aria-label="Your progress" className="mb-8">
        <Rule weight="heavy" />
        <div className="grid gap-x-10 gap-y-5 pt-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] sm:items-end">
          <div>
            <p className="font-mono text-xs text-ink-faint">questions.solved</p>
            <p className="mt-1 font-mono text-figure font-medium leading-none tabular-nums text-ink"><CountUp value={solvedTotal} /><span className="text-ink-faint">/{data.index.length}</span></p>
            <HeatBar className="mt-3" value={solvedTotal} max={data.index.length} label="Questions solved" />
          </div>
          <ul className="grid grid-cols-3 gap-x-4 border-t border-surface-border pt-3 sm:border-t-0 sm:pt-0">
            {byLevel.map((l, i) => (
              <li key={l.level}>
                <p className="pq-glyph text-xs"><HeatGlyph level={i + 1} max={3} label={l.level} showLabel /></p>
                <p className="mt-1 font-mono text-xl tabular-nums text-ink"><CountUp value={l.solved} /><span className="text-sm text-ink-faint">/{l.total}</span></p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Topics: a ruled index of plain links (the in-page anchors), each with its solved count. No chips. */}
      <nav aria-label="Topics" className="mb-8">
        <p className="mb-2 font-mono text-xs text-ink-faint">topics</p>
        <ul className="grid border-t border-surface-border sm:grid-cols-2 sm:gap-x-8 lg:grid-cols-3">
          {data.topics.map((t) => {
            const qs = data.index.filter((q) => q.topic === t.slug);
            const done = qs.filter((q) => isSolved(q.number)).length;
            return (
              <li key={t.slug} className="border-b border-surface-border">
                <a href={`#t-${t.slug}`} className="flex min-h-[40px] items-baseline justify-between gap-3 py-2 text-sm text-ink hover:underline">
                  <span className="truncate">{t.label}</span>
                  <span className={`shrink-0 font-mono text-xs tabular-nums ${done === qs.length && qs.length ? "text-accent" : "text-ink-muted"}`}>{done}/{qs.length}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Filters: a plain ruled toolbar. Every control keeps its behaviour; the difficulty toggles are text with a 2 px rule. */}
      <div data-help="questions-filters" role="search" aria-label="Filter questions" className="z-30 -mx-4 mb-6 md:sticky md:top-16 flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-[color:var(--color-border-strong)] bg-surface px-4 py-2 sm:mx-0 sm:px-0">
        <label className="relative min-w-[200px] flex-1 basis-full lg:basis-0">
          <span className="sr-only">Search questions</span>
          <Search className="absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, topic or concept…"
            className="min-h-[40px] w-full border-0 border-b border-[color:var(--color-border-strong)] bg-transparent py-2 pl-6 pr-2 text-sm text-ink outline-none placeholder:text-ink-faint focus:border-ink"
          />
        </label>
        <div className="flex items-center" role="group" aria-label="Difficulty">
          {LEVELS.map((l) => (
            <button key={l} type="button" onClick={() => setLevel(l)} aria-pressed={level === l} className="pq-toggle">{l}</button>
          ))}
          <HelpTooltip id="difficulty-levels" label="What do the difficulty levels mean?" />
        </div>
        <label className="flex min-h-[40px] items-center gap-2 px-1 text-sm text-ink-muted">
          <input type="checkbox" checked={trapsOnly} onChange={(e) => setTrapsOnly(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--color-ink))]" />
          Common traps only
        </label>
        <label className="flex min-h-[40px] items-center gap-2 px-1 text-sm text-ink-muted">
          <input type="checkbox" checked={unsolvedOnly} onChange={(e) => setUnsolvedOnly(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--color-ink))]" />
          Unsolved only
        </label>
        <label className="flex min-h-[40px] items-center gap-2 px-1 text-sm text-ink-muted">
          <input type="checkbox" checked={triedOnly} onChange={(e) => setTriedOnly(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--color-ink))]" />
          Tried, not solved
        </label>
        {topicFilter && (
          <span className="flex min-h-[40px] items-center gap-2 px-1 text-sm text-ink">
            Topic: <strong>{topicFilter.label}</strong>
            <button type="button" className="pq-link text-xs" onClick={() => setUrlFilter({ ...urlFilter, topic: "" })} aria-label={`Clear the topic filter ${topicFilter.label}`}>Clear</button>
          </span>
        )}
        <button type="button" onClick={random} className={buttonClass("secondary", "sm")}>
          <Shuffle className="h-4 w-4" aria-hidden /> Random
        </button>
      </div>

      <QuestionGrid>
        {(fresh) => (filtering ? (
        <>
          <p className="mb-2 font-mono text-xs text-ink-muted" aria-live="polite">{filtered.length} matching questions</p>
          {filtered.length ? (
            <ul className="pq-list">
              {filtered.map((q) => <PracticeQuestionRow key={q.slug} q={q} solved={isSolved(q.number)} tried={isTried(q.number)} due={isDue(q.number)} fresh={fresh.has(q.number)} showTopic />)}
            </ul>
          ) : (
            <div className="border-t border-surface-border py-6">
              <p className="font-semibold text-ink">No questions match</p>
              <p className="mt-1 text-sm text-ink-muted">Try a different word, or loosen the filters.</p>
              <button type="button" className={`${buttonClass("secondary", "sm")} mt-3`} onClick={() => { setUrlFilter(NO_URL_FILTER); setTrapsOnly(false); setUnsolvedOnly(false); setTriedOnly(false); }}>Clear all filters</button>
            </div>
          )}
          <RowCount count={filtered.length} noun="row" className="mt-2" />
        </>
      ) : (
        data.topics.map((t) => {
          const rows = index.filter((q) => q.topic === t.slug);
          return (
            <section key={t.slug} className="mb-10 scroll-mt-36" aria-labelledby={`t-${t.slug}`}>
              <Rule weight="heavy" />
              <div className="mb-1 mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h2 id={`t-${t.slug}`} className="font-display text-xl font-bold text-ink">{t.label}</h2>
                <span className="flex items-center gap-4 whitespace-nowrap">
                  <TopicProgress done={doneIn(t.slug)} total={totalIn(t.slug)} />
                  <Link to={`/topics/${t.slug}`} className="pq-link text-sm">Topic page</Link>
                </span>
              </div>
              <ul className="pq-list">
                {rows.map((q) => <PracticeQuestionRow key={q.slug} q={q} solved={isSolved(q.number)} tried={isTried(q.number)} due={isDue(q.number)} fresh={fresh.has(q.number)} />)}
              </ul>
              <RowCount count={rows.length} noun="row" className="mt-2" />
            </section>
          );
        })
      )
        )}
      </QuestionGrid>
      {content.custom.length > 0 && (
        <section className="mb-10" aria-labelledby="more-questions">
          <Rule weight="heavy" />
          <h2 id="more-questions" className="mb-1 mt-3 font-display text-xl font-bold text-ink">More questions</h2>
          <p className="mb-3 text-sm text-ink-muted">Added by the DataForge team; graded on the same Northwind database.</p>
          <ul className="pq-list">
            {content.custom.map((c) => (
              <li key={c.slug}>
                <Link to={`/questions/custom?q=${c.slug}`} className="pq-row">
                  <span className="pq-key" />
                  <span className="pq-main"><span className="pq-title truncate">{c.title}</span></span>
                  <span className="pq-concept">{c.topic}</span>
                  <span className="pq-diff"><DifficultyGlyph level={c.difficulty} /></span>
                  <span className="pq-stamp" />
                </Link>
              </li>
            ))}
          </ul>
          <RowCount count={content.custom.length} noun="row" className="mt-2" />
        </section>
      )}
    </Container>
  );
}
