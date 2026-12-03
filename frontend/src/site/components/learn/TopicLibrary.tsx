import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../ui";
import { RowCount } from "../ledger";
import {
  LEVELS, NO_FILTER, RESOURCE_TYPES, SUBJECTS, categoriesFor, filterTopics, isFiltered, topicEyebrow, topicProgress,
  type ResourceType, type Subject, type TopicFilter, type TopicLite,
} from "../../lib/learnTopics";
import type { DailyState } from "../../lib/dailyProgress";
import type { Progress } from "../../lib/progress";
import { LevelMark, StatusMark, TopicDuration } from "./shared";
import { SectionShell } from "./SectionShell";
import "./learn.css";
import { useUrlFilter } from "../../lib/useUrlFilter";

const PAGE = 12;
const SUBJECT_IDS = SUBJECTS.map((s) => s.id) as string[];
const TYPE_IDS = RESOURCE_TYPES.map((t) => t.id) as string[];

/** The filter the URL describes (?q=&subject=&level=&type=&topic=). Unknown values are ignored, so a stale link never breaks the page. */
export function filterFromSearch(search: string): TopicFilter {
  const p = new URLSearchParams(search);
  const subject = p.get("subject") ?? "";
  const level = p.get("level") ?? "";
  const type = p.get("type") ?? "";
  return {
    q: (p.get("q") ?? "").slice(0, 80),
    subject: SUBJECT_IDS.includes(subject) ? (subject as Subject) : "all",
    level: (LEVELS as readonly string[]).includes(level) ? level : "all",
    type: TYPE_IDS.includes(type) ? (type as ResourceType) : "all",
    category: (p.get("topic") ?? "all").slice(0, 60) || "all",
  };
}

export function filterToSearch(f: TopicFilter): string {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set("q", f.q.trim());
  if (f.subject !== "all") p.set("subject", f.subject);
  if (f.level !== "all") p.set("level", f.level);
  if (f.type !== "all") p.set("type", f.type);
  if (f.category !== "all") p.set("topic", f.category);
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** Library filter state, kept in the address (see useUrlFilter). */
export function useTopicFilter(): [TopicFilter, (f: TopicFilter) => void] {
  return useUrlFilter(NO_FILTER, filterFromSearch, filterToSearch);
}

const RESOURCE_WORDS: { type: ResourceType; one: string; many: string }[] = [
  { type: "practice", one: "practice problem", many: "practice problems" },
  { type: "pattern", one: "pattern", many: "patterns" },
  { type: "guide", one: "concept guide", many: "concept guides" },
  { type: "map", one: "mind map", many: "mind maps" },
  { type: "project", one: "project", many: "projects" },
  { type: "visual", one: "visual explanation", many: "visual explanations" },
  { type: "daily", one: "Daily Learning phase", many: "Daily Learning phases" },
];

/** One topic as a ruled row: subject and level in the left column, title and what it covers, then its status. The row is one link. */
export function TopicRow({ t, progress, daily }: { t: TopicLite; progress: Pick<Progress, "read" | "questions">; daily: DailyState }) {
  const st = topicProgress(t, progress, daily);
  const resources = RESOURCE_WORDS.filter((r) => t.n[r.type] > 0).map((r) => `${t.n[r.type]} ${t.n[r.type] === 1 ? r.one : r.many}`);
  return (
    <li className="ln-row ln-topic">
      <Link to={`/learn/topic/${t.id}`} data-topic={t.id}>
        <span className="min-w-0">
          <span className="ln-key block">{topicEyebrow(t.subject, t.categoryLabel)}</span>
          <LevelMark level={t.level} className="mt-1" />
        </span>
        <span className="min-w-0">
          <span className="ln-row__title block">{t.title}</span>
          <span className="ln-row__sub mt-0.5 line-clamp-2 block">{t.description}</span>
          {resources.length > 0 && <span className="ln-row__meta mt-1 block">{resources.join(" · ")}</span>}
        </span>
        <span className="flex items-baseline justify-between gap-3 md:flex-col md:items-end md:gap-1">
          <StatusMark status={st.status} label={st.label} />
          <TopicDuration minutes={t.minutes} />
        </span>
      </Link>
    </li>
  );
}

export function TopicLibrary({ topics, filter, setFilter, progress, daily }: { topics: TopicLite[]; filter: TopicFilter; setFilter: (f: TopicFilter) => void; progress: Pick<Progress, "read" | "questions">; daily: DailyState }) {
  const [shown, setShown] = useState(PAGE);
  const results = useMemo(() => filterTopics(topics, filter), [topics, filter]);
  useEffect(() => setShown(PAGE), [filter]);
  const categories = useMemo(() => categoriesFor(topics, filter.subject), [topics, filter.subject]);
  const levels = LEVELS.filter((l) => topics.some((t) => t.level === l));
  const types = RESOURCE_TYPES.filter((r) => topics.some((t) => t.n[r.id] > 0));
  const set = (patch: Partial<TopicFilter>) => setFilter({ ...filter, ...patch });
  const active = isFiltered(filter);
  const countBy = (s: Subject) => topics.filter((t) => t.subject === s).length;
  const visible = results.slice(0, shown);

  return (
    <SectionShell id="topics-heading" title="Explore topics" help="hub-topics" eyebrow={{ table: "topics", column: "title", type: "text" }}
      note="Every theory note and analytics module in one searchable library. Open a topic to see its notes, practice and projects together.">
      <form role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="relative block">
          <span className="sr-only">Search topics</span>
          <input type="search" value={filter.q} onChange={(e) => set({ q: e.target.value })} placeholder="Search by name, category or what it covers" className="ln-input min-h-[44px] pr-10" />
          {filter.q && <button type="button" aria-label="Clear search" onClick={() => set({ q: "" })} className="absolute right-1 top-1 inline-flex h-9 w-9 items-center justify-center font-mono text-ink-muted hover:text-ink"><span aria-hidden="true">×</span></button>}
        </label>
      </form>
      <div role="group" aria-label="Subject" className="ln-tabs mt-4">
        {[{ id: "all" as const, label: "All subjects", count: topics.length }, ...SUBJECTS.map((s) => ({ id: s.id, label: s.label, count: countBy(s.id) }))].map((s) => (
          <button key={s.id} type="button" className="ln-tab" aria-pressed={filter.subject === s.id} onClick={() => set({ subject: s.id, category: "all" })}>
            {s.label}<span className="ln-tab__n">{s.count}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="ln-field">Difficulty
          <select className="ln-input mt-1" value={filter.level} onChange={(e) => set({ level: e.target.value })}>
            <option value="all">All levels</option>
            {levels.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
        <label className="ln-field">Topic
          <select className="ln-input mt-1" value={filter.category} onChange={(e) => set({ category: e.target.value })}>
            <option value="all">All topics</option>
            {categories.map((c) => <option key={c.slug} value={c.slug}>{c.label} ({c.count})</option>)}
          </select>
        </label>
        <label className="ln-field">Resource type
          <select className="ln-input mt-1" value={filter.type} onChange={(e) => set({ type: e.target.value as TopicFilter["type"] })}>
            <option value="all">Any resource</option>
            {types.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
        </label>
      </div>

      <div className="mb-2 mt-6 flex flex-wrap items-center justify-between gap-2">
        <p role="status" aria-live="polite" className="font-mono text-xs text-ink-muted">
          {results.length === 0 ? "No topics found" : `Showing ${Math.min(shown, results.length)} of ${results.length} topic${results.length === 1 ? "" : "s"}`}
        </p>
        {active && <Button variant="ghost" size="sm" onClick={() => setFilter(NO_FILTER)}>Clear filters</Button>}
      </div>

      {results.length === 0 ? (
        <div className="border-t border-surface-border pt-4">
          <p className="font-semibold text-ink">No topics match these filters</p>
          <p className="mt-1 text-sm text-ink-muted">Try a shorter search, another subject, or remove the resource type.</p>
          <div className="mt-3"><Button variant="secondary" onClick={() => setFilter(NO_FILTER)}>Clear filters</Button></div>
          <RowCount className="mt-3" count={0} noun="topic" />
        </div>
      ) : (
        <>
          <ul className="ln-rows" aria-label="Topics">
            {visible.map((t) => <TopicRow key={t.id} t={t} progress={progress} daily={daily} />)}
          </ul>
          <RowCount className="mt-2" count={results.length} noun="topic" />
          {results.length > shown && (
            <div className="mt-4">
              <Button variant="secondary" onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, results.length - shown)} more <span className="text-ink-faint">({results.length - shown} left)</span></Button>
            </div>
          )}
        </>
      )}
    </SectionShell>
  );
}
