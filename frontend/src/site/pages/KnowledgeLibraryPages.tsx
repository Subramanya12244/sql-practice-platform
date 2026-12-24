/**
 * Knowledge Library pages (Agent B): hub, subject landing and concept-note shell. One lazy chunk (routes.tsx lazyRoute).
 * Page data comes from the generated index through lib/klib/registry (route load()); everything that depends on the visitor
 * (recently viewed, suggestions, read marks, the full browse list) appears only after mount, so prerender and hydration match.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { usePage } from "../SiteApp";
import { Breadcrumbs, Button, Container, PageHeader } from "../components/ui";
import { RowCount } from "../components/ledger";
import { SectionShell } from "../components/learn/SectionShell";
import { InlineMarkdown, Markdown } from "../components/Markdown";
import { Seo, breadcrumbs } from "../lib/seo";
import { useMounted } from "../lib/useDaily";
import { useUrlFilter } from "../lib/useUrlFilter";
import { useProgress } from "../lib/progress";
import { useRecent as useVnRecent } from "../lib/vnotes/recent";
import { noteHref, type NoteId } from "../lib/vnotes/types";
import { inlinePlain } from "../lib/vnotes/inline";
import { Md as InlineMd } from "../components/vnotes/blocks/Md";
import { getEntries, listSearchEntries, refsFor } from "../lib/klib/registry";
import { recordKlibRecent, useKlibRecent } from "../lib/klib/recent";
import { entryState, markConceptRead, useKlibProgress } from "../lib/klib/progress";
import { DEFAULT_FILTER, applyFilter, filterFromSearch, filterToSearch, type LibraryFilter } from "../lib/klib/filters";
import { DIFFICULTIES, SUBJECT_META, subjectMeta } from "../lib/klib/subjects";
import { LIBRARY_KINDS, type ConceptExample, type ConceptNote, type KlibBlock, type LibraryEntry, type LibraryKind } from "../lib/klib/types";
import type { EntryLite, EntryRef } from "../lib/klib/indexTypes";
import {

  ConceptNoteViewImpl, CoverageBar, LibrarySearchImpl, CoverageLegend, DifficultyMark, EntryRow, ExportSlot, KIND_BLURB, KIND_LABEL, LibraryStyle, RefList,
  SearchSlot, TopicMap, sourceLabel,
} from "../components/klib/library/parts";
import { FORMAT_FILTERS, isFormatFilter, matchesFormat, type FormatFilter } from "../components/dual/select/FormatBadges";
import { DualSelectPanel } from "../components/dual/select/DualSelectPanel";
import { DualProgress } from "../components/dual/progress/DualProgress";

const HUB = "/knowledge-library";
const PAGE = 20;
const kindLabel = (k: LibraryKind) => KIND_LABEL[k];
/** "1 visual note", "3 mind maps": labels are plural ("Visual Notes"), so drop the final "s" for one. */
const countLabel = (n: number, label: string) => `${n} ${n === 1 ? label.toLowerCase().replace(/ies$/, "y").replace(/s$/, "") : label.toLowerCase()}`;
/** With E's search box on the page, `q` belongs to it: the browse list then filters by kind, subject and level only. */
const OWN_Q = !LibrarySearchImpl;
const currentSearch = () => (typeof window === "undefined" ? "" : window.location.search);
/**
 * G (dual-format library): the hub browse list also filters by module (the entry's category within its course/subject) and by
 * format (`fmt`: has handwritten notes / printed only). Their address parameters (`mod`, `fmt`) are distinct from the search
 * box's (`format`) so the two never overwrite each other.
 */
type HubFilter = LibraryFilter & { module: string; format: FormatFilter };
const HUB_DEFAULT: HubFilter = { ...DEFAULT_FILTER, module: "", format: "" };
const hubParse = (q: string): HubFilter => {
  const p = new URLSearchParams(q);
  const fmt = p.get("fmt");
  return { ...filterFromSearch(q), ...(OWN_Q ? {} : { q: "" }), module: (p.get("mod") ?? "").slice(0, 120), format: isFormatFilter(fmt) ? fmt : "" };
};
const extra = (list: LibraryEntry[], f: HubFilter) => list.filter((e) => (!f.module || e.category === f.module) && matchesFormat(e.id, f.format));
const hubSerialize = (f: HubFilter) => {
  const p = new URLSearchParams(filterToSearch(f, DEFAULT_FILTER, currentSearch(), OWN_Q));
  if (f.module) p.set("mod", f.module); else p.delete("mod");
  if (f.format) p.set("fmt", f.format); else p.delete("fmt");
  const out = p.toString();
  return out ? `?${out}` : "";
};

/** Read state per entry, from the store its progressKey names; empty until mount. */
function useEntryState(mounted: boolean) {
  const progress = useProgress();
  const klib = useKlibProgress();
  return (key?: string) => (mounted ? entryState(key, progress, klib) : null);
}

const liteOf = (e: LibraryEntry): EntryLite => ({
  id: e.id, kind: e.kind, title: e.title, subject: e.subject, category: e.category, difficulty: e.difficulty, summary: e.summary,
  href: e.source.href, topics: e.topics, estMinutes: e.estMinutes, progressKey: e.progressKey,
});

function AlsoIn() {
  return (
    <p className="mt-10 text-sm text-ink-muted" data-testid="klib-also">
      The library lists these hubs too: <Link to="/visual-notes" className="text-ink underline underline-offset-2 hover:text-accent">Visual Notes</Link> ·{" "}
      <Link to="/notes" className="text-ink underline underline-offset-2 hover:text-accent">Theory notes</Link> ·{" "}
      <Link to="/mindmaps" className="text-ink underline underline-offset-2 hover:text-accent">Mind maps</Link> ·{" "}
      <Link to="/shortcuts" className="text-ink underline underline-offset-2 hover:text-accent">Shortcuts &amp; cheat sheets</Link> ·{" "}
      <Link to="/daily" className="text-ink underline underline-offset-2 hover:text-accent">Daily Learning</Link>
    </p>
  );
}

// ── Recently viewed (three local stores, read-only, merged by page) ───────
interface RecentRow { key: string; title: string; href: string; at: string }
function useMergedRecent(mounted: boolean): RecentRow[] {
  const klib = useKlibRecent();
  const vn = useVnRecent();
  const progress = useProgress();
  return useMemo(() => {
    if (!mounted) return [];
    const rows: RecentRow[] = [
      ...klib.map((r) => ({ key: r.id, title: r.title, href: r.href, at: r.at })),
      ...vn.map((r) => ({ key: `vn:${r.id}`, title: r.title, href: noteHref(r.id as NoteId), at: r.at })),
      ...(progress.recent ?? []).map((r) => ({ key: r.key, title: r.title, href: r.path, at: r.at })),
    ].sort((a, b) => b.at.localeCompare(a.at));
    const seen = new Set<string>();
    return rows.filter((r) => (seen.has(r.href) ? false : (seen.add(r.href), true))).slice(0, 8);
  }, [mounted, klib, vn, progress.recent]);
}

/** Prerequisites of what was viewed recently that are not read yet: the only "recommended" signal used. */
function useSuggestions(recent: RecentRow[], mounted: boolean): EntryRef[] | null {
  const progress = useProgress();
  const klib = useKlibProgress();
  const [out, setOut] = useState<EntryRef[] | null>(null);
  const ids = recent.map((r) => r.key).filter((k) => /^[a-z]+:/.test(k)).join("|");
  useEffect(() => {
    if (!mounted) return;
    let live = true;
    const list = ids ? ids.split("|") : [];
    void getEntries(list).then(async (entries) => {
      const viewed = new Set(list);
      const pre = [...new Set(entries.flatMap((e) => e.prerequisites))].filter((p) => !viewed.has(p));
      const refs = await refsFor(pre);
      // Entry ids double as progress keys for notes, Daily days and concept notes (the stores entryState reads).
      const unread = pre.filter((p) => refs[p] && !entryState(p, progress, klib));
      if (live) setOut(unread.slice(0, 6).map((p) => refs[p]));
    });
    return () => { live = false; };
  }, [ids, mounted, progress, klib]);
  return out;
}

// ── Hub ──────────────────────────────────────────────────────────────────
export function KnowledgeLibraryHubPage() {
  const { data } = usePage();
  const s = data.klibSummary!;
  const mounted = useMounted();
  const [filter, setFilter] = useUrlFilter<HubFilter>(HUB_DEFAULT, hubParse, hubSerialize);
  const [entries, setEntries] = useState<LibraryEntry[] | null>(null);
  const [shown, setShown] = useState(PAGE);
  const stateOf = useEntryState(mounted);
  const recent = useMergedRecent(mounted);
  const suggested = useSuggestions(recent, mounted);

  useEffect(() => {
    if (!mounted) return;
    let live = true;
    void listSearchEntries().then((e) => live && setEntries(e));
    return () => { live = false; };
  }, [mounted]);
  useEffect(() => setShown(PAGE), [filter]);

  const results = useMemo(() => (entries ? extra(applyFilter(entries, filter), filter) : []), [entries, filter]);
  /** Modules (categories) of the current kind and subject, for the Module filter. */
  const modules = useMemo(() => (entries ? [...new Set(applyFilter(entries, { ...filter, q: "", difficulty: "all" }).map((e) => e.category))].sort((a, b) => a.localeCompare(b)) : []), [entries, filter]);
  const kindCount = (k: LibraryKind) => entries ? extra(applyFilter(entries, { ...filter, kind: k }), { ...filter, module: "" }).length
    : filter.subject === "all" ? s.byKind[k] : s.subjects.find((x) => x.id === filter.subject)?.byKind[k] ?? 0;
  // A new kind or subject has other modules: the module choice is cleared with it.
  const set = (patch: Partial<HubFilter>) => setFilter({ ...filter, ...("kind" in patch || "subject" in patch ? { module: "" } : {}), ...patch });
  const filtered = (OWN_Q && filter.q.trim() !== "") || filter.subject !== "all" || filter.difficulty !== "all" || !!filter.module || !!filter.format;
  const start = s.concepts.filter((c) => c.difficulty === "Beginner").map((c) => ({ id: c.id, title: c.title, href: c.href }));
  const foundations = [...start, ...s.foundations.filter((f) => !start.some((x) => x.id === f.id))].slice(0, 8);

  return (
    <Container>
      <LibraryStyle />
      <Seo
        title="Knowledge Library: SQL, Python, APIs, Data Engineering, Pandas and Dev Tools"
        description={`One library for every DataForge note: ${s.total} entries across six subjects, from theory and visual notes to problem notes, datasets, mind maps and revision sheets.`}
        path={HUB}
        jsonLd={[breadcrumbs([{ name: "Home", path: "/" }, { name: "Knowledge Library", path: HUB }])]}
      />
      <PageHeader eyebrow="Learn" title="Knowledge Library"
        intro={`${s.total} entries across six subjects. Every entry opens the page that already teaches it; new concept notes written for the library live here too. Theory and exercise notes are kept apart: pick a kind below.`} />
      <SearchSlot loadEntries={listSearchEntries} value={filter.q} onChange={(q) => set({ q })} />

      <SectionShell id="klib-subjects-heading" title="Subjects" eyebrow={{ table: "library", column: "subject", type: "text" }}
        note="Topic coverage counts only entries that teach a target topic: a library concept note, or existing theory rated full depth in the content audit.">
        <ul className="ln-rows" aria-label="Subjects">
          {s.subjects.map((x, i) => (
            <li key={x.id} className="ln-row kl-subject" data-subject={x.id}>
              <Link to={`${HUB}/${x.id}`}>
                <span className="ln-key">{String(i + 1).padStart(2, "0")}</span>
                <span className="min-w-0">
                  <span className="ln-row__title block">{x.label}</span>
                  <span className="ln-row__sub mt-0.5 block">{x.blurb}</span>
                  <span className="ln-row__meta mt-1 block">{LIBRARY_KINDS.filter((k) => x.byKind[k.id]).map((k) => countLabel(x.byKind[k.id], k.label)).join(" · ")}</span>
                </span>
                <span className="block min-w-0">
                  <span className="ln-fig block">{x.total} entries</span>
                  <span className="mt-2 block"><CoverageBar klib={x.coverage.klib} existing={x.coverage.existing} total={x.coverage.topics} label={x.label} /></span>
                  <span className="ln-row__meta mt-1 block">{x.coverage.klib + x.coverage.existing} of {x.coverage.topics} topics covered</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-3"><CoverageLegend
          klib={s.subjects.reduce((n, x) => n + x.coverage.klib, 0)}
          existing={s.subjects.reduce((n, x) => n + x.coverage.existing, 0)}
          missing={s.subjects.reduce((n, x) => n + x.coverage.missing, 0)} /></div>
      </SectionShell>

      <SectionShell id="klib-browse-heading" title="Browse by kind" eyebrow={{ table: "library", column: "kind", type: "enum" }} note={KIND_BLURB[filter.kind]}>
        <div role="group" aria-label="Kind of note" className="ln-tabs">
          {LIBRARY_KINDS.map((k) => (
            <button key={k.id} type="button" className="ln-tab" aria-pressed={filter.kind === k.id} onClick={() => set({ kind: k.id })} data-kind={k.id}>
              {k.label}<span className="ln-tab__n">{kindCount(k.id)}</span>
            </button>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="ln-field">Course
            <select className="ln-input mt-1" value={filter.subject} onChange={(e) => set({ subject: e.target.value as LibraryFilter["subject"] })} data-testid="klib-browse-course">
              <option value="all">All subjects</option>
              {SUBJECT_META.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
          <label className="ln-field">Difficulty
            <select className="ln-input mt-1" value={filter.difficulty} onChange={(e) => set({ difficulty: e.target.value as LibraryFilter["difficulty"] })}>
              <option value="all">All levels</option>
              {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="ln-field">Module
            <select className="ln-input mt-1" value={filter.module} onChange={(e) => set({ module: e.target.value })} data-testid="klib-browse-module">
              <option value="">All modules</option>
              {filter.module && !modules.includes(filter.module) && <option value={filter.module}>{filter.module}</option>}
              {modules.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <label className="ln-field">Format
            <select className="ln-input mt-1" value={filter.format} onChange={(e) => set({ format: e.target.value as FormatFilter })} data-testid="klib-browse-format">
              <option value="">Any format</option>
              {FORMAT_FILTERS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
          </label>
        </div>
        <div className="mb-2 mt-6 flex flex-wrap items-center justify-between gap-2">
          <p role="status" aria-live="polite" className="font-mono text-xs text-ink-muted" data-testid="klib-browse-status">
            {!entries ? "Loading the library list…" : results.length === 0 ? `No ${kindLabel(filter.kind).toLowerCase()} match` : `Showing ${Math.min(shown, results.length)} of ${countLabel(results.length, kindLabel(filter.kind))}`}
          </p>
          {filtered && <Button variant="ghost" size="sm" onClick={() => setFilter({ ...HUB_DEFAULT, kind: filter.kind })}>Clear filters</Button>}
        </div>
        {!entries ? (
          <p aria-busy="true" className="border-t border-surface-border pt-4 text-sm text-ink-muted">Open a subject above to see its full list, or wait a moment for the filters.</p>
        ) : results.length === 0 ? (
          <div className="border-t border-surface-border pt-4">
            <p className="font-semibold text-ink">Nothing matches these filters</p>
            <p className="mt-1 text-sm text-ink-muted">Try another kind, subject or level, or a shorter search.</p>
            <RowCount className="mt-3" count={0} noun="entry" />
          </div>
        ) : (
          <>
            <ul className="ln-rows" aria-label={kindLabel(filter.kind)}>
              {results.slice(0, shown).map((e) => <EntryRow key={e.id} e={liteOf(e)} state={stateOf(e.progressKey)} />)}
            </ul>
            <RowCount className="mt-2" count={results.length} noun="entry" />
            {results.length > shown && <div className="mt-4"><Button variant="secondary" onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, results.length - shown)} more</Button></div>}
          </>
        )}
      </SectionShell>

      {s.concepts.length > 0 && (
        <SectionShell id="klib-new-heading" title="Concept notes written for the library" eyebrow={{ table: "library", column: "concept_note", type: "text" }}
          note="Short visual entry points with diagrams, checked examples and interview questions. Each links the long-form theory it builds on.">
          <ul className="ln-rows" aria-label="Library concept notes">
            {s.concepts.map((c) => <EntryRow key={c.id} e={{ ...c, kind: "concept", topics: [] }} state={stateOf(c.id)} />)}
          </ul>
        </SectionShell>
      )}

      <SectionShell id="klib-recent-heading" title="Recently viewed" eyebrow={{ table: "this_device", column: "recent", type: "local" }}
        note="Pages you opened in the library, Visual Notes, notes, patterns and maps. Stored on this device only.">
        {mounted
          ? <RefList label="Recently viewed" items={recent.map((r) => ({ key: r.href, title: r.title, href: r.href, note: sourceLabel(r.key) }))} empty="Nothing yet. Pages you open appear here." />
          : <p className="text-sm text-ink-muted" aria-busy="true">Your recently viewed pages appear here.</p>}
        <h3 className="mt-8 font-semibold text-ink">{suggested && suggested.length ? "Before you go further" : "Good places to start"}</h3>
        <p className="mt-1 text-sm text-ink-muted">
          {suggested && suggested.length
            ? "Prerequisites of what you viewed recently that you have not marked as read."
            : "Beginner concept notes, and the first beginner theory note of each subject that needs no prerequisite. Chosen from the curriculum structure, not from popularity."}
        </p>
        <div className="mt-3">
          <RefList label="Suggested" items={(suggested && suggested.length ? suggested : foundations).map((r) => ({ key: r.id, title: r.title, href: r.href, note: sourceLabel(r.id) }))} />
        </div>
      </SectionShell>

      <DualProgress />
      <DualSelectPanel entries={entries} />
      <ExportSlot scope="hub" />
      <AlsoIn />
    </Container>
  );
}

// ── Subject landing ──────────────────────────────────────────────────────
export function KnowledgeLibrarySubjectPage() {
  const { data } = usePage();
  const p = data.klibSubject!;
  const path = `${HUB}/${p.subject}`;
  const mounted = useMounted();
  const stateOf = useEntryState(mounted);
  const kinds = LIBRARY_KINDS.filter((k) => p.entries.some((e) => e.kind === k.id));
  const base: LibraryFilter = { ...DEFAULT_FILTER, kind: kinds[0]?.id ?? "concept", subject: p.subject };
  const [filter, setFilter] = useUrlFilter<LibraryFilter>(base,
    (q) => ({ ...filterFromSearch(q, base), subject: p.subject, q: "" }),
    (f) => filterToSearch({ ...f, subject: base.subject, q: "" }, base, currentSearch(), false));
  const set = (patch: Partial<LibraryFilter>) => setFilter({ ...filter, ...patch });
  const list = applyFilter(p.entries, filter);
  const groups = useMemo(() => {
    const m = new Map<string, EntryLite[]>();
    for (const e of list) m.set(e.category, [...(m.get(e.category) ?? []), e]);
    return [...m];
  }, [list]);
  const byId = useMemo(() => new Map(p.entries.map((e) => [e.id, e])), [p.entries]);
  const titleOf = (id: string): EntryRef | undefined => {
    const e = byId.get(id);
    return e ? { id, title: e.title, href: e.href, kind: e.kind, subject: e.subject } : p.refs[id];
  };
  const cov = {
    klib: p.topics.filter((t) => t.klib.length).length,
    existing: p.topics.filter((t) => !t.klib.length && t.existing.length).length,
    missing: p.topics.filter((t) => !t.klib.length && !t.existing.length).length,
  };

  return (
    <Container>
      <LibraryStyle />
      <Seo title={`${p.label}: Knowledge Library`} description={`${p.blurb} ${p.entries.length} entries: concept and theory notes, visual notes, problem notes and revision sheets, with a map of which topics are covered.`}
        path={path} jsonLd={[breadcrumbs([{ name: "Home", path: "/" }, { name: "Knowledge Library", path: HUB }, { name: p.label, path }])]} />
      <Breadcrumbs items={[{ label: "Knowledge Library", to: HUB }, { label: p.label }]} />
      <PageHeader eyebrow="Knowledge Library" title={p.label} intro={`${p.blurb} ${p.entries.length} entries.`} />
      <nav aria-label="Subjects" className="ln-tabs mb-6">
        {SUBJECT_META.map((m) => (
          <Link key={m.id} to={`${HUB}/${m.id}`} className="ln-tab inline-flex items-end" aria-current={m.id === p.subject ? "page" : undefined}>{m.short}</Link>
        ))}
      </nav>
      <SearchSlot loadEntries={listSearchEntries} subject={p.subject} />

      <SectionShell id="klib-topics-heading" title="Topic map" eyebrow={{ table: p.subject, column: "topic", type: "coverage" }}
        note="The target topics of this subject and what teaches each one today. A topic counts as covered only by an entry that teaches it in full.">
        <CoverageLegend {...cov} />
        <div className="mt-3"><TopicMap topics={p.topics} titleOf={titleOf} /></div>
      </SectionShell>

      <SectionShell id="klib-entries-heading" title="Entries" eyebrow={{ table: p.subject, column: "kind", type: "enum" }} note={KIND_BLURB[filter.kind]}>
        <div role="group" aria-label="Kind of note" className="ln-tabs">
          {kinds.map((k) => (
            <button key={k.id} type="button" className="ln-tab" aria-pressed={filter.kind === k.id} onClick={() => set({ kind: k.id })} data-kind={k.id}>
              {k.label}<span className="ln-tab__n">{p.entries.filter((e) => e.kind === k.id).length}</span>
            </button>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="ln-field">Difficulty
            <select className="ln-input mt-1" value={filter.difficulty} onChange={(e) => set({ difficulty: e.target.value as LibraryFilter["difficulty"] })}>
              <option value="all">All levels</option>
              {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
        </div>
        <p role="status" aria-live="polite" className="mb-2 mt-6 font-mono text-xs text-ink-muted">{countLabel(list.length, kindLabel(filter.kind))}</p>
        {groups.length === 0
          ? <p className="border-t border-surface-border pt-4 text-sm text-ink-muted">Nothing at this level. Choose another difficulty.</p>
          : groups.map(([cat, rows]) => (
            <div key={cat} className="kl-group">
              <h3 className="kl-group__head"><span>{cat}</span><span>{rows.length}</span></h3>
              <ul className="ln-rows" aria-label={cat}>{rows.map((e) => <EntryRow key={e.id} e={e} state={stateOf(e.progressKey)} />)}</ul>
            </div>
          ))}
      </SectionShell>

      <DualSelectPanel entries={p.entries} subject={p.subject} />
      <ExportSlot scope="subject" subject={p.subject} />
      <AlsoIn />
    </Container>
  );
}

// ── Concept note ─────────────────────────────────────────────────────────
function Md({ md }: { md: string }) {
  return <Markdown source={md} />;
}

/** Minimal block renderer for the fallback view (D's ConceptNoteView replaces all of this when present). */
function Block({ b }: { b: KlibBlock }) {
  const x = b as unknown as Record<string, unknown> & { type: string };
  if (x.type === "diagram") {
    const spec = (b as Extract<KlibBlock, { type: "diagram" }>).spec;
    return (
      <figure className="border-l-2 border-surface-border pl-3">
        <figcaption className="font-semibold text-ink">Diagram: {spec.title}</figcaption>
        {spec.desc && <p className="mt-1 text-sm text-ink-muted">{spec.desc}</p>}
        {spec.steps && <ol className="mt-1 list-decimal pl-5 text-sm text-ink-muted">{spec.steps.map((s) => <li key={s.label}>{s.label}</li>)}</ol>}
      </figure>
    );
  }
  if (x.type === "comparison") {
    const c = b as Extract<KlibBlock, { type: "comparison" }>;
    return (
      <div className="kl-out"><table>
        {c.title && <caption className="text-left font-semibold text-ink">{c.title}</caption>}
        <thead><tr><th />{c.columns.map((col) => <th key={col.title}>{col.title}</th>)}</tr></thead>
        <tbody>{c.rows.map((r) => <tr key={r.label}><th>{r.label}</th>{r.cells.map((cell, i) => <td key={i}><InlineMarkdown source={cell} /></td>)}</tr>)}</tbody>
      </table></div>
    );
  }
  const title = typeof x.title === "string" ? x.title : null;
  const md = typeof x.md === "string" ? x.md : null;
  const items = Array.isArray(x.items) ? (x.items as unknown[]).filter((i): i is string => typeof i === "string") : [];
  if (!md && !items.length) return title ? <p className="font-semibold text-ink">{title}</p> : null;
  return (
    <div className={x.type === "callout" ? "border-l-2 border-ink pl-3" : undefined}>
      {title && <p className="font-semibold text-ink">{title}</p>}
      {md && <Md md={md} />}
      {items.length > 0 && <ul className="list-disc pl-5">{items.map((it) => <li key={it}><InlineMarkdown source={it} /></li>)}</ul>}
    </div>
  );
}

const RUN_LABEL: Record<ConceptExample["run"], string> = {
  pglite: "Output of a real PostgreSQL (PGlite) run, checked by tests",
  cpython: "Output of a real CPython run, checked by tests",
  none: "Illustrative output: not executed",
};

function Example({ ex }: { ex: ConceptExample }) {
  return (
    <div className="mt-4">
      <h3 className="font-semibold text-ink">{ex.title}</h3>
      {ex.setup && <details className="mt-2"><summary className="cursor-pointer text-sm text-ink-muted">Sample data</summary><pre className="kl-code mt-1"><code>{ex.setup}</code></pre></details>}
      <pre className="kl-code mt-2"><code>{ex.code}</code></pre>
      {ex.walkthrough.length > 0 && (
        <ol className="mt-2 space-y-1 text-sm">{ex.walkthrough.map((w) => <li key={w.lines.join("-")}><span className="ledger-mono text-ink-faint">L{w.lines[0]}{w.lines[1] !== w.lines[0] ? `–${w.lines[1]}` : ""}</span> <InlineMarkdown source={w.md} /></li>)}</ol>
      )}
      {ex.output && (
        <div className="mt-2">
          <p className="font-mono text-xs text-ink-muted">{RUN_LABEL[ex.run]}</p>
          {ex.output.kind === "table" ? (
            <div className="kl-out mt-1"><table><thead><tr>{ex.output.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{ex.output.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c === null ? <span className="null-glyph">NULL</span> : String(c)}</td>)}</tr>)}</tbody></table></div>
          ) : <pre className="kl-code mt-1"><code>{ex.output.text}</code></pre>}
        </div>
      )}
      {ex.outputNote && <div className="mt-1 text-sm text-ink-muted"><InlineMarkdown source={ex.outputNote} /></div>}
    </div>
  );
}

function Sec({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section aria-labelledby={id}><h2 id={id} className="font-display text-xl font-bold text-ink">{title}</h2><div className="mt-2 space-y-3">{children}</div></section>;
}
const Bullets = ({ items }: { items: string[] }) => <ul className="list-disc space-y-1 pl-5">{items.map((m) => <li key={m}><InlineMarkdown source={m} /></li>)}</ul>;

/** Readable fallback of every ConceptNote field, used until D's ConceptNoteView exists. */
function FallbackNote({ note: n }: { note: ConceptNote }) {
  return (
    <div className="kl-note" data-testid="klib-fallback-view">
      <Sec id="kl-learn" title="What you will learn"><Bullets items={n.learn} /></Sec>
      <Sec id="kl-def" title="Definition"><Md md={n.definition} /></Sec>
      <Sec id="kl-why" title="Why it matters"><Md md={n.why} />{n.analogy && <div className="border-l-2 border-surface-border pl-3"><Md md={n.analogy} /></div>}</Sec>
      <Sec id="kl-how" title="How it works">{n.howItWorks.map((h) => <div key={inlinePlain(h.heading)}><h3 className="font-semibold text-ink"><InlineMd md={h.heading} /></h3>{h.blocks.map((b, i) => <Block key={i} b={b} />)}</div>)}</Sec>
      <Sec id="kl-visual" title="Visual">{n.visual.map((b, i) => <Block key={i} b={b} />)}</Sec>
      {n.syntax && <Sec id="kl-syntax" title="Syntax"><pre className="kl-code"><code>{n.syntax.template}</code></pre><dl className="space-y-1 text-sm">{n.syntax.parts.map((p) => <div key={p.key}><dt className="inline font-semibold text-ink">{p.label}{p.optional ? " (optional)" : ""}: </dt><dd className="inline"><InlineMarkdown source={p.md} /></dd></div>)}</dl></Sec>}
      <Sec id="kl-examples" title="Examples">{n.examples.map((ex) => <Example key={ex.title} ex={ex} />)}</Sec>
      <Sec id="kl-mistakes" title="Common mistakes">{n.mistakes.map((m) => (
        <div key={m.title}><h3 className="font-semibold text-ink">{m.title}</h3>
          {(["wrong", "right"] as const).map((side) => { const v = m[side]; return <div key={side} className="mt-1"><p className="font-mono text-xs text-ink-muted">{side === "wrong" ? "✗ Wrong" : "✓ Right"}</p>{"code" in v ? <pre className="kl-code"><code>{v.code}</code></pre> : <Md md={v.md} />}</div>; })}
          <div className="mt-1 text-sm"><InlineMarkdown source={m.why} /></div></div>
      ))}</Sec>
      <Sec id="kl-when" title="When to use it"><Bullets items={n.whenToUse} /><h3 className="font-semibold text-ink">When not to</h3><Bullets items={n.whenNotToUse} /></Sec>
      <Sec id="kl-interview" title="Interview questions">{n.interview.map((q) => <details key={q.q}><summary className="cursor-pointer font-semibold text-ink">{q.q}</summary><Md md={q.a} /></details>)}</Sec>
      <Sec id="kl-revision" title="Revision summary"><Bullets items={n.revision} /></Sec>
      {n.keyTerms && <Sec id="kl-terms" title="Key terms"><dl className="space-y-1">{n.keyTerms.map((t) => <div key={t.term}><dt className="inline font-semibold text-ink">{t.term}: </dt><dd className="inline"><InlineMarkdown source={t.md} /></dd></div>)}</dl></Sec>}
      {n.references && <Sec id="kl-refs" title="References"><ul className="list-disc pl-5 text-sm text-ink-muted">{n.references.map((r) => <li key={r}>{r}</li>)}</ul></Sec>}
    </div>
  );
}

export function KnowledgeLibraryNotePage() {
  const { data } = usePage();
  const n = data.klibNote!;
  const refs = data.klibRefs ?? {};
  const m = subjectMeta(n.subject);
  const href = `${HUB}/${n.subject}/${n.id}`;
  const id = `klib:${n.id}`;
  const mounted = useMounted();
  const progress = useKlibProgress();
  const read = mounted && !!progress.read[id];
  useEffect(() => recordKlibRecent({ id, title: n.title, href }), [id, n.title, href]);
  const linkRows = (ids: string[]) => ids.filter((x) => refs[x]).map((x) => ({ key: x, title: refs[x].title, href: refs[x].href, note: sourceLabel(x) }));

  return (
    <Container>
      <LibraryStyle />
      <Seo title={`${n.title}: ${m.label} concept note`} description={n.summary} path={href}
        jsonLd={[breadcrumbs([{ name: "Home", path: "/" }, { name: "Knowledge Library", path: HUB }, { name: m.label, path: `${HUB}/${n.subject}` }, { name: n.title, path: href }])]} />
      <Breadcrumbs items={[{ label: "Knowledge Library", to: HUB }, { label: m.label, to: `${HUB}/${n.subject}` }, { label: n.title }]} />
      {ConceptNoteViewImpl ? (
        // D's sheet renders the title, every section, related/deeper reading and practice; the shell adds the breadcrumb,
        // the read mark (this device only) and the export slot.
        <article className="py-6" data-klib-note={n.id}>
          {/* F guest edit (klib): the export slot (Download PDF / Add to study pack) sits in this action row, above the sheet. */}
          <div className="mb-3 flex flex-wrap items-start justify-end gap-2">
            <Button variant={read ? "secondary" : "ghost"} size="sm" onClick={() => markConceptRead(id, !read)} aria-pressed={read}>
              {read ? "✓ Marked as read" : "Mark as read"}
            </Button>
            <ExportSlot scope="note" subject={n.subject} noteId={id} />
          </div>
          <ConceptNoteViewImpl note={n} related={[...n.prerequisites, ...n.related].filter((x) => refs[x]).map((x) => ({ id: x, title: refs[x].title, href: refs[x].href, kind: refs[x].kind }))} />
        </article>
      ) : (
      <article className="mx-auto max-w-3xl py-6" data-klib-note={n.id}>
        <header className="mb-8">
          <p className="ln-key">{m.label} · {n.category}</p>
          <h1 className="mt-1 font-display text-3xl font-bold text-ink">{n.title}</h1>
          <p className="mt-2 text-ink-muted">{n.summary}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <DifficultyMark level={n.difficulty} />
            <span className="ln-mono text-xs text-ink-faint">{n.estMinutes} min</span>
            <Button variant={read ? "secondary" : "primary"} size="sm" onClick={() => markConceptRead(id, !read)} aria-pressed={read}>
              {read ? "✓ Marked as read" : "Mark as read"}
            </Button>
          </div>
        </header>
        <FallbackNote note={n} />

        <section aria-labelledby="kl-links" className="mt-10">
          <h2 id="kl-links" className="font-display text-xl font-bold text-ink">Related in DataForge</h2>
          {n.prerequisites.length > 0 && <><h3 className="mt-4 font-semibold text-ink">Before you start</h3><RefList label="Prerequisites" items={linkRows(n.prerequisites)} /></>}
          {n.deeperReading.length > 0 && <><h3 className="mt-4 font-semibold text-ink">Go deeper</h3>
            <RefList label="Deeper reading" items={n.deeperReading.map((d) => ({ key: d.entryId, title: d.label, href: refs[d.entryId]?.href ?? d.href, note: sourceLabel(d.entryId) }))} /></>}
          {n.related.length > 0 && <><h3 className="mt-4 font-semibold text-ink">Related</h3><RefList label="Related" items={linkRows(n.related)} /></>}
          {n.practice.length > 0 && <><h3 className="mt-4 font-semibold text-ink">Practice</h3>
            <RefList label="Practice" items={n.practice.map((p) => ({ key: `${p.kind}:${p.ref}`, title: p.label, href: p.href, note: p.kind.replace("-", " ") }))} /></>}
        </section>
        <ExportSlot scope="note" subject={n.subject} noteId={id} />
      </article>
      )}
    </Container>
  );
}
