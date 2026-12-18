/**
 * Knowledge Library search box + results (agent E). Mounted by B's hub (and subject pages with `subject`).
 *
 * Early typing is never lost (F3-02 pattern, docs/kl-audit/E_SEARCH_NAV_AUDIT.md §1.4):
 *   - it renders inside the page's own chunk, which routes.tsx preloads before hydrateRoot, so it hydrates in place (no remount);
 *   - after mount it adopts the DOM values of its fields (typed or picked before React attached listeners), then the address
 *     (`?q=&kind=&subject=&difficulty=`), never reading `location` during render (prerender has no query string);
 *   - it is a real `<form method="get">`: Enter before hydration performs a GET with `?q=`, which the mount step then applies;
 *   - the index loads lazily (`loadEntries`, an `import()` of the generated search file); what is typed meanwhile is kept and the
 *     query runs as soon as the index arrives.
 * Keyboard: combobox + listbox with aria-activedescendant (↑/↓ move, Enter opens, Escape clears the selection, then the text).
 * Results are labelled by kind (concept notes vs problem notes visibly distinct). Highlights are <mark> from text ranges.
 */
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BookOpen, Database, ListChecks, Loader2, Network, PenLine, Search, Target, X } from "lucide-react";
import { KLIB_SUBJECTS, LIBRARY_KINDS, type Difficulty, type KlibSubject, type LibraryEntry, type LibraryKind } from "../../../lib/klib/types";
import { buildSearchIndex, didYouMean, liveSuggestions, searchLibrary, segments, type Range, type SearchFilters, type SearchIndex } from "../../../lib/klib/search";
import { FORMAT_FILTERS, FormatBadges, isFormatFilter, matchesFormat, type FormatFilter } from "../../dual/select/FormatBadges";
import css from "./search.css?inline";

export interface LibrarySearchProps {
  /** Every published entry (B: `registry.listSearchEntries`). Called once, after mount. */
  loadEntries: () => Promise<LibraryEntry[]>;
  /** Pin a subject (subject landing page): the subject filter is fixed and hidden. */
  subject?: KlibSubject;
  /** Form action for the pre-hydration GET. Defaults to the hub. */
  action?: string;
  /** Candidate suggestion queries; only those with results are shown. */
  suggestions?: readonly string[];
  /** Max results rendered before "Show more". */
  pageSize?: number;
  className?: string;
}

const DIFFICULTIES: Difficulty[] = ["Beginner", "Intermediate", "Advanced"];
const KIND_LABEL = new Map(LIBRARY_KINDS.map((k) => [k.id, k.label]));
const SUBJECT_LABEL = new Map(KLIB_SUBJECTS.map((s) => [s.id, s.label]));
const KIND_ICON: Record<LibraryKind, typeof BookOpen> = { concept: BookOpen, visual: PenLine, problem: Target, dataset: Database, mindmap: Network, revision: ListChecks };
/** Singular kind names for the result label ("Concept note", "Problem note"). */
const KIND_ONE: Record<LibraryKind, string> = { concept: "Concept note", visual: "Visual note", problem: "Problem note", dataset: "Dataset note", mindmap: "Mind map", revision: "Revision note" };
const SOURCE_LABEL: Partial<Record<LibraryEntry["source"]["type"], string>> = {
  klib: "Library note", "theory-note": "Theory note", "concept-guide": "Concept guide", daily: "Daily lesson", lesson: "Lesson", vnote: "Visual Notes",
  pattern: "Pattern", shortcut: "Shortcuts", cheatsheet: "Cheat sheet", dataset: "Dataset", "visual-tool": "Interactive tool", mindmap: "Mind map",
};
export const DEFAULT_SUGGESTIONS = ["cte", "window functions", "joins", "http status codes", "pagination", "decorators", "generators", "groupby", "broadcasting", "etl vs elt", "docker", "indexes"];

/** `format` (G, dual-format library): "" any, "handwritten" has a handwritten note, "printed" printed only. */
interface State { q: string; kind: LibraryKind | ""; subject: KlibSubject | ""; difficulty: Difficulty | ""; format: FormatFilter }
const EMPTY: State = { q: "", kind: "", subject: "", difficulty: "", format: "" };
const isKind = (v: string): v is LibraryKind => KIND_LABEL.has(v as LibraryKind);
const isSubject = (v: string): v is KlibSubject => SUBJECT_LABEL.has(v as KlibSubject);
const isDifficulty = (v: string): v is Difficulty => (DIFFICULTIES as string[]).includes(v);

/** Values to adopt after hydration: DOM field values first (typed before React listened), then the address. Exported for tests. */
export function initialSearchState(form: HTMLFormElement | null, search: string): State {
  const url = new URLSearchParams(search);
  const read = (name: keyof State) => {
    const el = form?.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;
    return (el && "value" in el && el.value) || url.get(name) || "";
  };
  const kind = read("kind"), subject = read("subject"), difficulty = read("difficulty"), format = read("format");
  return { q: read("q").slice(0, 120), kind: isKind(kind) ? kind : "", subject: isSubject(subject) ? subject : "", difficulty: isDifficulty(difficulty) ? difficulty : "", format: isFormatFilter(format) ? format : "" };
}

function Marked({ text, ranges }: { text: string; ranges: Range[] }) {
  if (!ranges.length) return <>{text}</>;
  return <>{segments(text, ranges).map((s, i) => (s.mark ? <mark key={i}>{s.text}</mark> : <span key={i}>{s.text}</span>))}</>;
}

export function LibrarySearch({ loadEntries, subject: pinned, action = "/knowledge-library", suggestions = DEFAULT_SUGGESTIONS, pageSize = 30, className = "" }: LibrarySearchProps) {
  const uid = useId();
  const listId = `${uid}-list`;
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [s, setS] = useState<State>(EMPTY);
  const [applied, setApplied] = useState(false);
  const [dq, setDq] = useState(""); // debounced query
  const [entries, setEntries] = useState<LibraryEntry[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [active, setActive] = useState(-1);
  const [limit, setLimit] = useState(pageSize);
  const seeded = useRef<State | null>(null);
  const loader = useRef(loadEntries); // called once: an inline loader prop must not reload the index on every render

  // Mount: adopt pre-hydration DOM values, then the address (held in a ref: StrictMode re-runs must not re-read a rewritten URL).
  useEffect(() => {
    seeded.current ??= initialSearchState(formRef.current, window.location.search);
    setS(seeded.current);
    setDq(seeded.current.q);
    setApplied(true);
  }, []);

  // Index: load once after mount; typing meanwhile is kept in state and runs when it arrives.
  useEffect(() => {
    let live = true;
    loader.current()
      .then((list) => { if (live) setEntries(list); })
      .catch(() => { if (live) setLoadError(true); });
    return () => { live = false; };
  }, []);

  // Debounce the query (the input itself updates on every keystroke).
  useEffect(() => {
    if (s.q === dq) return;
    const t = window.setTimeout(() => setDq(s.q), 120);
    return () => window.clearTimeout(t);
  }, [s.q, dq]);

  // One index per format filter (G): the format narrows the entry set itself, so totals, facets and paging stay exact.
  const index = useMemo<SearchIndex | null>(() => (entries ? buildSearchIndex(s.format ? entries.filter((e) => matchesFormat(e.id, s.format)) : entries) : null), [entries, s.format]);
  const filters: SearchFilters = { kind: s.kind, subject: pinned ?? s.subject, difficulty: s.difficulty };
  const searching = !!dq.trim() || !!s.kind || !!s.difficulty || !!s.format || (!pinned && !!s.subject);
  const result = useMemo(() => (index ? searchLibrary(index, dq, filters, { limit }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [index, dq, filters.kind, filters.subject, filters.difficulty, limit]);
  const hits = searching && result ? result.hits : [];

  // Keep the address in step (replaceState: no history entry per keystroke). Other parameters are preserved.
  useEffect(() => {
    if (!applied) return;
    const p = new URLSearchParams(window.location.search);
    const put = (k: string, v: string) => (v ? p.set(k, v) : p.delete(k));
    put("q", dq.trim());
    put("kind", s.kind);
    if (!pinned) put("subject", s.subject);
    put("difficulty", s.difficulty);
    put("format", s.format);
    const qs = p.toString();
    const next = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(window.history.state, "", next);
  }, [applied, dq, s.kind, s.subject, s.difficulty, s.format, pinned]);

  useEffect(() => { setActive(-1); setLimit(pageSize); }, [dq, s.kind, s.subject, s.difficulty, s.format, pageSize]);

  const set = (patch: Partial<State>) => setS((x) => ({ ...x, ...patch }));
  const clear = () => { setS((x) => ({ ...EMPTY, subject: pinned ? x.subject : "" })); setDq(""); inputRef.current?.focus(); };
  const optId = (i: number) => `${uid}-opt-${i}`;

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && hits.length) { e.preventDefault(); setActive((a) => Math.min(hits.length - 1, a + 1)); }
    else if (e.key === "ArrowUp" && hits.length) { e.preventDefault(); setActive((a) => Math.max(-1, a - 1)); }
    else if (e.key === "Home" && active >= 0) { e.preventDefault(); setActive(0); }
    else if (e.key === "End" && active >= 0) { e.preventDefault(); setActive(hits.length - 1); }
    else if (e.key === "Escape") {
      if (active >= 0) { e.preventDefault(); setActive(-1); }
      else if (s.q) { e.preventDefault(); set({ q: "" }); setDq(""); }
    } else if (e.key === "Enter" && active >= 0 && hits[active]) { e.preventDefault(); navigate(hits[active].entry.source.href); }
  };
  // Scroll the active option into view.
  useEffect(() => {
    if (active < 0) return;
    document.getElementById(optId(active))?.scrollIntoView?.({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const onSubmit = (e: FormEvent) => { e.preventDefault(); setDq(s.q); };

  const counts = result && searching ? LIBRARY_KINDS.map((k) => ({ k: k.id, n: hits.filter((h) => h.entry.kind === k.id).length })).filter((x) => x.n) : [];
  const facet = (dim: "kind" | "subject" | "difficulty", v: string) => (result && searching ? ` (${(result.facets[dim] as Record<string, number>)[v] ?? 0})` : "");
  const fix = index && searching && result && !result.total && dq ? didYouMean(index, dq, filters) : null;
  const chips = index ? liveSuggestions(index, suggestions, { subject: pinned }) : [...suggestions].slice(0, 8);
  const status = !searching ? "" : !index ? (loadError ? "The search index could not be loaded." : "Loading the library index…")
    : `${result!.total} ${result!.total === 1 ? "result" : "results"}${dq.trim() ? ` for “${dq.trim()}”` : ""}.`;
  const select = "h-11 min-w-0 rounded-control border border-surface-border bg-surface px-2 text-sm text-ink";

  return (
    <div className={`kls ${className}`} data-testid="klib-search">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <form ref={formRef} role="search" aria-label="Search the Knowledge Library" method="get" action={action} onSubmit={onSubmit} data-pinned={pinned ? "" : undefined}
        className="kls-form grid grid-cols-2 gap-3 md:items-end">
        <label className="col-span-2 flex flex-col gap-1 text-xs font-medium text-ink-muted md:col-span-1">
          Search
          <span className="relative">
            <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-ink-faint" aria-hidden />
            <input
              ref={inputRef}
              type="search"
              name="q"
              value={s.q}
              onChange={(e) => set({ q: e.target.value })}
              onKeyDown={onKey}
              placeholder="Concepts, notes, problems: cte, http, groupby"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={hits.length > 0}
              aria-controls={listId}
              aria-activedescendant={active >= 0 && hits[active] ? optId(active) : undefined}
              aria-describedby={`${uid}-status`}
              className="h-11 w-full rounded-control border border-surface-border bg-surface pl-9 pr-9 text-base text-ink md:text-sm"
              data-testid="klib-search-input"
            />
            {s.q && (
              <button type="button" onClick={clear} aria-label="Clear search" className="absolute right-1 top-1 flex h-9 w-9 items-center justify-center text-ink-faint hover:text-ink">
                <X className="h-4 w-4" aria-hidden />
              </button>
            )}
          </span>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-ink-muted">
          Kind
          <select name="kind" value={s.kind} onChange={(e) => set({ kind: e.target.value as State["kind"] })} className={select} data-testid="klib-filter-kind">
            <option value="">All kinds</option>
            {LIBRARY_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}{facet("kind", k.id)}</option>)}
          </select>
        </label>
        {!pinned && (
          <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-ink-muted">
            Subject
            <select name="subject" value={s.subject} onChange={(e) => set({ subject: e.target.value as State["subject"] })} className={select} data-testid="klib-filter-subject">
              <option value="">All subjects</option>
              {KLIB_SUBJECTS.map((x) => <option key={x.id} value={x.id}>{x.label}{facet("subject", x.id)}</option>)}
            </select>
          </label>
        )}
        <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-ink-muted">
          Difficulty
          <select name="difficulty" value={s.difficulty} onChange={(e) => set({ difficulty: e.target.value as State["difficulty"] })} className={select} data-testid="klib-filter-difficulty">
            <option value="">Any difficulty</option>
            {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}{facet("difficulty", d)}</option>)}
          </select>
        </label>
        <label className={`flex min-w-0 flex-col gap-1 text-xs font-medium text-ink-muted ${pinned ? "col-span-2 md:col-span-1" : ""}`}>
          Format
          <select name="format" value={s.format} onChange={(e) => set({ format: e.target.value as FormatFilter })} className={select} data-testid="klib-filter-format">
            <option value="">Any format</option>
            {FORMAT_FILTERS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
        </label>
        <button type="submit" className="sr-only">Search</button>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
        <p id={`${uid}-status`} aria-live="polite" data-testid="klib-search-status" className="mr-auto">
          {searching && !index && !loadError && <Loader2 className="mr-1 inline h-4 w-4 animate-spin" aria-hidden />}{status}
        </p>
        {counts.length > 1 && <p className="text-xs" aria-hidden>{counts.map((c) => `${c.n} ${KIND_LABEL.get(c.k)!.toLowerCase()}`).join(" · ")}</p>}
        {searching && <button type="button" onClick={clear} className="text-xs font-medium text-ink underline underline-offset-2">Clear search and filters</button>}
      </div>

      {searching && index && result && !result.total && (
        <div className="mt-4 rounded-card border border-dashed border-surface-border p-4 text-sm" data-testid="klib-search-empty">
          <p className="font-medium text-ink">Nothing in the library matches{dq.trim() ? ` “${dq.trim()}”` : ""}{s.kind || s.difficulty || s.format || (!pinned && s.subject) ? " with these filters" : ""}.</p>
          {fix && <p className="mt-1">Did you mean <button type="button" className="font-medium text-ink underline underline-offset-2" onClick={() => { set({ q: fix }); setDq(fix); }}>{fix}</button>?</p>}
          <p className="mt-1 text-ink-muted">Try fewer words, a broader kind, or one of these:</p>
          <Chips items={chips} onPick={(c) => { setS((x) => ({ ...EMPTY, subject: pinned ? x.subject : "", q: c })); setDq(c); }} />
        </div>
      )}
      {!searching && (
        <div className="mt-3" data-testid="klib-search-suggestions">
          <p className="text-xs text-ink-faint">Try a search:</p>
          <Chips items={chips} onPick={(c) => { set({ q: c }); setDq(c); inputRef.current?.focus(); }} />
        </div>
      )}

      <div id={listId} role="listbox" aria-label="Search results" className={hits.length ? "mt-3 border-t border-surface-border" : ""} data-testid="klib-search-results">
        {hits.map((h, i) => {
          const e = h.entry;
          const Icon = KIND_ICON[e.kind] ?? BookOpen;
          return (
            <Link key={e.id} id={optId(i)} to={e.source.href} role="option" aria-selected={i === active} tabIndex={-1} data-kind={e.kind} data-entry={e.id}
              className="kls-opt border-b border-surface-border" onMouseEnter={() => setActive(i)}>
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="kls-kind">{KIND_ONE[e.kind]}</span>
                  <span className="font-medium text-ink"><Marked text={e.title} ranges={h.highlight.title} /></span>
                </span>
                {e.summary && <span className="kls-sum mt-0.5 block text-sm text-ink-muted"><Marked text={e.summary} ranges={h.highlight.summary} /></span>}
                <span className="mt-1 block text-xs text-ink-faint">
                  {[SUBJECT_LABEL.get(e.subject), SOURCE_LABEL[e.source.type], e.difficulty].filter(Boolean).join(" · ")}
                </span>
                <FormatBadges id={e.id} className="mt-1" />
              </span>
            </Link>
          );
        })}
      </div>
      {searching && result && result.total > hits.length && (
        <button type="button" onClick={() => setLimit(limit + pageSize)} className="mt-3 min-h-[44px] w-full rounded-control border border-surface-border text-sm font-medium text-ink hover:bg-hover/5">
          Show {Math.min(pageSize, result.total - hits.length)} more of {result.total - hits.length}
        </button>
      )}
    </div>
  );
}

function Chips({ items, onPick }: { items: readonly string[]; onPick: (q: string) => void }) {
  if (!items.length) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-2" aria-label="Suggested searches">
      {items.map((c) => <li key={c}><button type="button" className="kls-chip" onClick={() => onPick(c)}>{c}</button></li>)}
    </ul>
  );
}

export default LibrarySearch;
