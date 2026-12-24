/**
 * Visual Notes pages (lazy chunk, loaded through components/vnotes/hub/LazyVisualNotes.tsx):
 *   /visual-notes             hub: dataset, subject and problem notes; search, filters, recently viewed, favourites, downloads
 *   /visual-notes/:kind/:key  one note on paper, with section TOC, Player, download menu and related links
 * Data comes from the route loaders (registry); this module never lists or loads notes itself.
 */
import { createContext, lazy, Suspense, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, Download, Eye, Search, Star } from "lucide-react";
import { usePage } from "../SiteApp";
import type { PageData, QuestionSummary } from "../types";
import { Seo, breadcrumbs, clip } from "../lib/seo";
import { Badge, Breadcrumbs, Button, Chip, Container, Difficulty, EmptyState, PageHeader } from "../components/ui";
import { NoteSectionView, Paper } from "../components/vnotes/blocks";
import { Player } from "../components/vnotes/Player";
import { inlinePlain } from "../lib/vnotes/inline";
import { markRevealed, toggleBookmark, useProgress, type Progress } from "../lib/progress";
import { PAPER_STYLES, useVnPrefs, writePrefs } from "../lib/vnotes/prefs";
import { recordRecent, useDownloads, useRecent, type DownloadMap, type RecentNote } from "../lib/vnotes/recent";
import { noteHref, parseNoteId, vnBookmark, type NoteId, type NoteKind, type NoteMeta, type NoteSubject, type PaperStyle, type RelatedLink, type VisualNote } from "../lib/vnotes/types";

import { StudyMaterialsLinks } from "../components/vnotes/StudyMaterialsLinks";
import type { RelatedConcept } from "../lib/klib/context";

const NoteDownloadMenu = lazy(() => import("../components/vnotes/export"));
const StudyBookDialog = lazy(() => import("../components/vnotes/export/StudyBook"));

/** Hub multi-select for the study book (D-03). `null` when selection mode is off. */
interface Selection { has: (id: string) => boolean; toggle: (id: string) => void; setMany: (ids: string[], on: boolean) => void }
const SelectionCtx = createContext<Selection | null>(null);

function SelectBox({ n, className = "" }: { n: NoteMeta; className?: string }) {
  const sel = useContext(SelectionCtx);
  if (!sel) return null;
  return (
    <label className={`flex shrink-0 cursor-pointer items-center p-1.5 ${className}`}>
      <input type="checkbox" className="h-4 w-4" checked={sel.has(n.id)} onChange={() => sel.toggle(n.id)} aria-label={`Select ${n.title}`} data-testid="vn-select" />
    </label>
  );
}

/** Extra page data the Visual Notes routes add (kept here so types.ts stays untouched; F may move it there). */
/** Page-data fields of the Visual Notes routes (declared on PageData in types.ts). */
export type VnPageData = Pick<PageData, "vnote" | "vnotes">;

export const SUBJECT_LABEL: Record<NoteSubject, string> = { sql: "SQL", python: "Python", pandas: "Pandas", numpy: "NumPy", "data-engineering": "Data Engineering" };
const SUBJECTS = Object.keys(SUBJECT_LABEL) as NoteSubject[];
const DIFFICULTIES = ["Easy", "Medium", "Hard"] as const;
// D guest edit (klib): NoteKind gained "concept" (Knowledge Library notes, not listed in /visual-notes).
// B guest edit (dual-format): NoteKind gained "handwritten" (/handwritten/<type>/<ref>, not listed in /visual-notes either).
const KIND_LABEL: Record<NoteKind, string> = { dataset: "Dataset notes", subject: "Subject notes", sql: "Problem notes", python: "Problem notes", concept: "Concept notes", handwritten: "Handwritten notes" };
const STATUS_LABEL = { partial: "Partial", "needs-review": "Needs review" } as const;
const PAPER_LABEL: Record<PaperStyle, string> = { plain: "Plain", ruled: "Ruled", dotted: "Dotted", grid: "Grid" };

function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

// ── Filtering (pure, exported for tests) ─────────────────────────────────
export interface HubFilters { q: string; subject: NoteSubject | ""; topic: string; dataset: string; difficulty: string }
export const EMPTY_FILTERS: HubFilters = { q: "", subject: "", topic: "", dataset: "", difficulty: "" };

export function filterNotes(notes: NoteMeta[], f: HubFilters): NoteMeta[] {
  const terms = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  return notes.filter((n) => {
    if (f.subject && n.subject !== f.subject) return false;
    if (f.topic && n.topic !== f.topic) return false;
    if (f.dataset && n.datasetId !== f.dataset) return false;
    if (f.difficulty && n.difficulty !== f.difficulty) return false;
    if (!terms.length) return true;
    const hay = `${n.title} ${n.summary} ${n.tags.join(" ")} ${n.topic ?? ""}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}
/**
 * Filters to adopt after hydration: values present in the form's DOM (typed or picked before React attached its handlers) win,
 * then `?q=` from the address. `null` when there is nothing to adopt. Exported for tests.
 */
export function hubFiltersFromDom(form: HTMLFormElement | null, search: string): HubFilters | null {
  const url = new URLSearchParams(search);
  const field = (name: keyof HubFilters) => {
    const el = form?.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;
    return (el && "value" in el ? el.value : "") || url.get(name) || "";
  };
  const next: HubFilters = { q: field("q").slice(0, 120), subject: field("subject") as HubFilters["subject"], topic: field("topic"), dataset: field("dataset"), difficulty: field("difficulty") };
  if (next.subject && !(next.subject in SUBJECT_LABEL)) next.subject = "";
  return Object.values(next).some(Boolean) ? next : null;
}
const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b));
const favouriteIds = (p: Progress): NoteId[] => (p.bookmarks ?? []).filter((k) => k.startsWith("vn:")).map((k) => k.slice(3)).filter((k): k is NoteId => !!parseNoteId(k));
const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

// ── Small parts ──────────────────────────────────────────────────────────
function StatusBadge({ status, missing }: { status: NoteMeta["status"]; missing?: string[] }) {
  if (status === "complete") return null;
  return <Badge tone={status === "partial" ? "warn" : "danger"} className="shrink-0"><span title={missing?.length ? `Missing: ${missing.join(", ")}` : undefined}>{STATUS_LABEL[status]}</span></Badge>;
}
function Marks({ fav, downloaded }: { fav: boolean; downloaded?: string }) {
  return (
    <>
      {fav && <Star className="h-3.5 w-3.5 shrink-0 fill-current text-warn" aria-label="Favourite" />}
      {downloaded && <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] text-ink-faint" title={`Downloaded ${shortDate(downloaded)}`}><Download className="h-3.5 w-3.5" aria-hidden /><span className="sr-only">Downloaded {shortDate(downloaded)}</span></span>}
    </>
  );
}
function NoteRow({ n, fav, downloaded }: { n: NoteMeta; fav: boolean; downloaded?: string }) {
  return (
    <li className="rule-b-row flex items-center">
      <SelectBox n={n} />
      <Link to={n.href} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 px-1 py-2.5 hover:bg-hover/5">
        <span className="min-w-0 flex-1 basis-56 font-medium text-ink">{n.title}</span>
        <span className="flex flex-wrap items-center gap-1.5">
          <Chip>{SUBJECT_LABEL[n.subject]}</Chip>
          {n.difficulty && <Difficulty level={n.difficulty} />}
          <StatusBadge status={n.status} />
          <Marks fav={fav} downloaded={downloaded} />
        </span>
      </Link>
    </li>
  );
}
function NoteCard({ n, fav, downloaded }: { n: NoteMeta; fav: boolean; downloaded?: string }) {
  return (
    <li className="flex items-start gap-1">
      <SelectBox n={n} className="mt-3" />
      <Link to={n.href} className="flex h-full min-w-0 flex-1 flex-col gap-2 rounded-card border border-surface-border bg-surface-raised p-4 transition-[border-color] duration-base hover:border-ink/45">
        <span className="flex items-start gap-2">
          <span className="min-w-0 flex-1 font-display text-lg font-semibold leading-snug text-ink">{n.title}</span>
          <Marks fav={fav} downloaded={downloaded} />
        </span>
        <span className="line-clamp-3 text-sm text-ink-muted">{n.summary}</span>
        <span className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
          <Chip>{SUBJECT_LABEL[n.subject]}</Chip>
          <Chip>{n.sectionCount} sections</Chip>
          <StatusBadge status={n.status} />
        </span>
      </Link>
    </li>
  );
}

const PAGE = 12;
function TopicGroup({ topic, notes, open: forced, favs, downloads }: { topic: string; notes: NoteMeta[]; open: boolean; favs: Set<string>; downloads: DownloadMap }) {
  const [open, setOpen] = useState(forced);
  const [limit, setLimit] = useState(PAGE);
  const id = useId();
  useEffect(() => setOpen(forced), [forced]);
  const shown = notes.slice(0, limit);
  const sel = useContext(SelectionCtx);
  const allOn = !!sel && notes.every((n) => sel.has(n.id));
  return (
    <section className="border-b border-surface-border" aria-labelledby={`${id}-h`}>
      {sel && (
        <button type="button" onClick={() => sel.setMany(notes.map((n) => n.id), !allOn)} className="float-right mt-2.5 px-2 py-1 text-xs font-medium text-ink underline underline-offset-2">
          {allOn ? "Unselect" : "Select"} all {notes.length}<span className="sr-only"> in {topic}</span>
        </button>
      )}
      <h4 id={`${id}-h`} className="m-0">
        <button type="button" aria-expanded={open} aria-controls={`${id}-list`} onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-between gap-3 py-3 text-left font-semibold text-ink hover:bg-hover/5">
          <span>{topic}</span>
          <span className="font-mono text-xs font-normal text-ink-faint">{notes.length} {notes.length === 1 ? "note" : "notes"} {open ? "−" : "+"}</span>
        </button>
      </h4>
      {open && (
        <div id={`${id}-list`} className="pb-3">
          <ul>{shown.map((n) => <NoteRow key={n.id} n={n} fav={favs.has(n.id)} downloaded={downloads[n.id]} />)}</ul>
          {notes.length > limit && (
            <Button variant="ghost" size="sm" className="mt-2" onClick={() => setLimit(limit + PAGE * 4)}>
              Show {Math.min(PAGE * 4, notes.length - limit)} more of {notes.length - limit}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

function Select({ name, label, value, onChange, options, all }: { name?: string; label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; all: string }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-ink-muted">
      {label}
      <select name={name} value={value} onChange={(e) => onChange(e.target.value)} className="h-10 min-w-0 rounded-control border border-surface-border bg-surface px-2 text-sm text-ink">
        <option value="">{all}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

function ShelfList({ title, empty, items }: { title: string; empty: string; items: { id: string; href: string; title: string; aside?: ReactNode }[] }) {
  return (
    <section aria-label={title} className="min-w-0">
      <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
      {items.length ? (
        <ul className="mt-2">
          {items.map((it) => (
            <li key={it.id} className="rule-b-row">
              <Link to={it.href} className="flex items-center gap-2 px-1 py-2 text-sm hover:bg-hover/5">
                <span className="min-w-0 flex-1 truncate text-ink">{it.title}</span>
                {it.aside && <span className="shrink-0 text-xs text-ink-faint">{it.aside}</span>}
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm text-ink-muted">{empty}</p>}
    </section>
  );
}

// ── Hub ──────────────────────────────────────────────────────────────────
export function VisualNotesHubPage() {
  const { data } = usePage();
  const notes = useMemo(() => data.vnotes ?? [], [data]);
  const progress = useProgress();
  const recent = useRecent();
  const downloads = useDownloads();
  const mounted = useMounted();
  const [f, setF] = useState<HubFilters>(EMPTY_FILTERS);
  const set = (patch: Partial<HubFilters>) => setF((x) => ({ ...x, ...patch }));
  // F3-02 (agent E): adopt what was typed or picked before hydration (React attaches its listeners at hydrateRoot, so those
  // input events were never seen), then a `?q=` link (e.g. from the Knowledge Library). DOM value first, then the address.
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const seeded = hubFiltersFromDom(formRef.current, window.location.search);
    if (seeded) setF(seeded);
  }, []);

  const shown = useMemo(() => filterNotes(notes, f), [notes, f]);
  const topics = useMemo(() => uniq(notes.filter((n) => !f.subject || n.subject === f.subject).map((n) => n.topic)), [notes, f.subject]);
  const datasets = useMemo(() => uniq(notes.map((n) => n.datasetId)), [notes]);
  const favIds = mounted ? favouriteIds(progress) : [];
  const favs = new Set<string>(favIds);
  const byId = useMemo(() => new Map(notes.map((n) => [n.id as string, n])), [notes]);
  const active = Object.values(f).some(Boolean);

  const datasetNotes = shown.filter((n) => n.kind === "dataset");
  const subjectNotes = shown.filter((n) => n.kind === "subject");
  const problemNotes = shown.filter((n) => n.kind === "sql" || n.kind === "python");
  const problemTopics = useMemo(() => {
    const m = new Map<string, NoteMeta[]>();
    for (const n of problemNotes) {
      const t = `${SUBJECT_LABEL[n.subject]} · ${n.topic ?? "Other"}`;
      m.set(t, [...(m.get(t) ?? []), n]);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [problemNotes]);
  const openTopics = active && problemNotes.length <= 60;

  const recentItems = (mounted ? recent : []).slice(0, 6).map((r: RecentNote) => ({ id: r.id, href: noteHref(r.id), title: byId.get(r.id)?.title ?? r.title, aside: shortDate(r.at) }));
  const favItems = favIds.map((id) => byId.get(id)).filter((n): n is NoteMeta => !!n).map((n) => ({ id: n.id, href: n.href, title: n.title, aside: SUBJECT_LABEL[n.subject] }));
  const downloadedCount = mounted ? notes.filter((n) => downloads[n.id]).length : 0;

  // Study book selection (D-03): kept in memory for this visit; ids in catalogue order.
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [book, setBook] = useState<"book" | "zip" | null>(null);
  const selection = useMemo<Selection | null>(() => (selecting ? {
    has: (id) => picked.has(id),
    toggle: (id) => setPicked((p) => { const next = new Set(p); if (next.has(id)) next.delete(id); else next.add(id); return next; }),
    setMany: (ids, on) => setPicked((p) => { const next = new Set(p); for (const id of ids) if (on) next.add(id); else next.delete(id); return next; }),
  } : null), [selecting, picked]);
  const pickedIds = useMemo(() => notes.filter((n) => picked.has(n.id)).map((n) => n.id as NoteId), [notes, picked]);

  return (
    <SelectionCtx.Provider value={selection}>
    <Container>
      <Seo
        title="Visual Notes: SQL, Python, Pandas, NumPy and data engineering sketchnotes"
        description="Hand-drawn style study notes for every dataset, subject and practice problem: diagrams, annotated code, common mistakes and takeaways, animated section by section, downloadable as PDF."
        path="/visual-notes"
        jsonLd={[breadcrumbs([{ name: "Home", path: "/" }, { name: "Visual notes", path: "/visual-notes" }])]}
      />
      <PageHeader
        eyebrow="Visual notes"
        title="Visual Notes"
        intro={`${notes.length} notebook pages built from the real datasets, questions and exercises: schemas, query flow, annotated solutions and mistakes, drawn section by section.`}
      />
      <StudyMaterialsLinks current="/visual-notes" className="-mt-2 mb-6" />
      {/* agent E (klib): the Knowledge Library is the front door for theory; Visual Notes stays one shelf of it. */}
      <p className="-mt-3 mb-6 text-sm text-ink-muted" data-testid="vn-library-link">
        Looking for the theory behind a problem? <Link to="/knowledge-library" className="font-medium text-ink underline underline-offset-2">Browse the Knowledge Library</Link>: concept notes, theory notes, mind maps and these Visual Notes in one search.
      </p>

      <div className="grid gap-6 md:grid-cols-2" data-testid="vn-shelves">
        <ShelfList title="Recently viewed" empty="Notes you open appear here." items={recentItems} />
        <ShelfList title="Favourites" empty="Star a note to keep it here." items={favItems} />
      </div>
      {downloadedCount > 0 && <p className="mt-3 text-xs text-ink-muted"><Download className="mr-1 inline h-3.5 w-3.5" aria-hidden />{downloadedCount} downloaded {downloadedCount === 1 ? "note" : "notes"} (marked in the lists below).</p>}

      <form ref={formRef} role="search" aria-label="Find visual notes" method="get" action="/visual-notes" className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_auto] md:items-end" onSubmit={(e) => e.preventDefault()}>
        <label className="col-span-2 flex flex-col gap-1 text-xs font-medium text-ink-muted md:col-span-1">
          Search
          <span className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-faint" aria-hidden />
            <input type="search" name="q" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Title, summary or concept"
              className="h-10 w-full rounded-control border border-surface-border bg-surface pl-9 pr-3 text-sm text-ink" />
          </span>
        </label>
        <Select name="subject" label="Subject" value={f.subject} all="All subjects" onChange={(v) => set({ subject: v as HubFilters["subject"], topic: "" })} options={SUBJECTS.map((s) => ({ value: s, label: SUBJECT_LABEL[s] }))} />
        <Select name="topic" label="Topic" value={f.topic} all="All topics" onChange={(v) => set({ topic: v })} options={topics.map((t) => ({ value: t, label: t }))} />
        <Select name="dataset" label="Dataset" value={f.dataset} all="All datasets" onChange={(v) => set({ dataset: v })} options={datasets.map((d) => ({ value: d, label: d }))} />
        <Select name="difficulty" label="Difficulty" value={f.difficulty} all="Any difficulty" onChange={(v) => set({ difficulty: v })} options={DIFFICULTIES.map((d) => ({ value: d, label: d }))} />
        <Button variant="secondary" size="md" className="col-span-2 md:col-span-1" disabled={!active} onClick={() => setF(EMPTY_FILTERS)}>Clear</Button>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-ink-muted" aria-live="polite" data-testid="vn-result-count">
          {active ? `${shown.length} of ${notes.length} notes match.` : `${notes.length} notes.`}
        </p>
        {mounted && (
          <Button variant="secondary" size="sm" aria-pressed={selecting} onClick={() => setSelecting(!selecting)} data-testid="vn-select-mode">
            <BookOpen className="h-4 w-4" aria-hidden />{selecting ? "Done selecting" : "Select notes for a study book"}
          </Button>
        )}
        {selecting && (
          <Button variant="ghost" size="sm" onClick={() => selection?.setMany(shown.map((n) => n.id), true)} data-testid="vn-select-shown">
            Select all {shown.length} shown
          </Button>
        )}
      </div>

      {!notes.length && <div className="mt-8"><EmptyState title="No visual notes yet">Notes appear here as soon as they are built.</EmptyState></div>}
      {notes.length > 0 && !shown.length && (
        <div className="mt-8"><EmptyState title="No notes match these filters" action={<Button variant="secondary" onClick={() => setF(EMPTY_FILTERS)}>Clear filters</Button>}>Try fewer words or another subject.</EmptyState></div>
      )}

      {datasetNotes.length > 0 && (
        <section className="mt-10" aria-labelledby="vn-datasets">
          <h2 id="vn-datasets" className="font-display text-2xl font-bold text-ink">Dataset notes <span className="font-mono text-sm font-normal text-ink-faint">({datasetNotes.length})</span></h2>
          <p className="mt-1 text-sm text-ink-muted">Every table, key and relationship, with real sample rows and example queries. Practice databases are the ones the SQL Playground loads; lab datasets (marked "lab dataset") are the ones Labs and the capstones use.</p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{datasetNotes.map((n) => <NoteCard key={n.id} n={n} fav={favs.has(n.id)} downloaded={mounted ? downloads[n.id] : undefined} />)}</ul>
        </section>
      )}
      {subjectNotes.length > 0 && (
        <section className="mt-10" aria-labelledby="vn-subjects">
          <h2 id="vn-subjects" className="font-display text-2xl font-bold text-ink">Subject notes <span className="font-mono text-sm font-normal text-ink-faint">({subjectNotes.length})</span></h2>
          <p className="mt-1 text-sm text-ink-muted">One overview sketch per subject, linking to its problem notes.</p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{subjectNotes.map((n) => <NoteCard key={n.id} n={n} fav={favs.has(n.id)} downloaded={mounted ? downloads[n.id] : undefined} />)}</ul>
        </section>
      )}
      {problemNotes.length > 0 && (
        <section className="mt-10 pb-16" aria-labelledby="vn-problems">
          <h2 id="vn-problems" className="font-display text-2xl font-bold text-ink">Problem notes <span className="font-mono text-sm font-normal text-ink-faint">({problemNotes.length})</span></h2>
          <p className="mt-1 text-sm text-ink-muted">One page per SQL question and Python exercise, grouped by topic. Solutions stay hidden until you reveal them or solve the problem.</p>
          <div className="mt-3 border-t border-surface-border">
            {problemTopics.map(([t, list]) => <TopicGroup key={t} topic={t} notes={list} open={openTopics} favs={favs} downloads={mounted ? downloads : {}} />)}
          </div>
        </section>
      )}
      {selecting && (
        <div className="sticky bottom-0 z-30 -mx-4 mt-6 flex flex-wrap items-center gap-2 border-t border-surface-border bg-surface/95 px-4 py-3 backdrop-blur" role="region" aria-label="Study book selection" data-testid="vn-select-bar">
          <span className="mr-auto text-sm text-ink" aria-live="polite">{pickedIds.length} note{pickedIds.length === 1 ? "" : "s"} selected</span>
          <Button size="sm" disabled={!pickedIds.length} onClick={() => setBook("book")} data-testid="vn-build-book">Build study book (PDF)</Button>
          <Button variant="secondary" size="sm" disabled={!pickedIds.length} onClick={() => setBook("zip")} data-testid="vn-build-zip">ZIP of PDFs</Button>
          <Button variant="ghost" size="sm" disabled={!pickedIds.length} onClick={() => setPicked(new Set())}>Clear</Button>
        </div>
      )}
      {book && pickedIds.length > 0 && (
        <Suspense fallback={null}>
          <StudyBookDialog ids={pickedIds} title={`My study book (${pickedIds.length} notes)`} subtitle="Study book" initialFormat={book} onClose={() => setBook(null)} />
        </Suspense>
      )}
    </Container>
    </SelectionCtx.Provider>
  );
}

// ── Note page ────────────────────────────────────────────────────────────
/**
 * Client only: the Python note with its solution sections (reference solution, trace, explanation), built by Agent C's
 * `loadPythonNoteWithSolution` from the exercise's own lazy chunk. Never called during prerender (PY-015).
 */
export async function loadFullPythonNote(slug: string): Promise<VisualNote> {
  const { loadPythonNoteWithSolution } = await import("../lib/vnotes/providers/python");
  const note = await loadPythonNoteWithSolution(slug);
  if (!note) throw new Error("The solution notes for this exercise are not available.");
  return note;
}

export function VisualNotePage({ fromServer = false }: { fromServer?: boolean }) {
  const { data } = usePage();
  const note = data.vnote;
  if (!note) return null;
  return <NoteView key={note.id} note={note} index={data.index} fromServer={fromServer} concepts={data.klibRelated?.page} />;
}

function NoteView({ note, index, fromServer, concepts }: { note: VisualNote; index: QuestionSummary[]; fromServer: boolean; concepts?: RelatedConcept[] }) {
  const progress = useProgress();
  const prefs = useVnPrefs();
  const mounted = useMounted();
  const [rootEl, setRootEl] = useState<HTMLElement | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [fullNote, setFullNote] = useState<VisualNote | null>(null);
  const [fullError, setFullError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const isFav = mounted && !!progress.bookmarks?.includes(vnBookmark(note.id));

  useEffect(() => recordRecent(note.id, note.title), [note.id, note.title]);

  // Spoilers. SQL: open when the learner solved the question (same rule as the question page) or pressed Reveal.
  const question = note.kind === "sql" && note.source.problemSlug ? index.find((q) => q.slug === note.source.problemSlug) : undefined;
  const pySlug = note.kind === "python" ? note.source.problemSlug ?? parseNoteId(note.id)?.key : undefined;
  const solved = mounted && (question ? !!progress.questions[question.number]?.solvedAt : pySlug ? !!progress.lessons?.[`py:${pySlug}`] : false);
  const revealSpoilers = solved || revealed;
  const onReveal = () => {
    setRevealed(true);
    if (question && !solved) markRevealed(question.number);
  };
  // Python: the prerendered note has no solution sections at all (PY-015); build them in the browser when revealed or solved.
  useEffect(() => {
    if (!pySlug || !revealSpoilers || fullNote) return;
    let live = true;
    setFullError(null);
    loadFullPythonNote(pySlug).then((n) => { if (live) setFullNote(n); }).catch((e: unknown) => { if (live) setFullError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, [pySlug, revealSpoilers, fullNote]);

  const shown = fullNote ?? note;
  const contentKey = `${shown.id}|${fullNote ? "full" : "base"}|${revealSpoilers ? "open" : "closed"}`;
  const kindCrumb = note.kind === "sql" || note.kind === "python" ? "Problem notes" : KIND_LABEL[note.kind];
  const sections = shown.sections.map((s) => ({ id: s.id, heading: s.heading }));

  return (
    <Container wide className="max-w-[1320px]">
      <Seo
        title={`${note.title}: visual notes`}
        description={clip(note.summary || `Visual study notes: ${note.title}.`)}
        path={noteHref(note.id)}
        type="article"
        noindex={note.validation.status === "needs-review"}
        jsonLd={[breadcrumbs([{ name: "Home", path: "/" }, { name: "Visual notes", path: "/visual-notes" }, { name: note.title, path: noteHref(note.id) }])]}
      />
      <Breadcrumbs className="pt-6" items={[{ label: "Visual notes", to: "/visual-notes" }, { label: kindCrumb, to: "/visual-notes" }, { label: note.title }]} />
      <header className="pb-4 pt-4">
        <div className="flex flex-wrap items-start gap-3">
          <h1 className="min-w-0 flex-1 font-display text-h1 text-ink">{note.title}</h1>
          <StatusBadge status={note.validation.status} missing={note.validation.missing} />
        </div>
        {note.summary && <p className="mt-2 max-w-3xl text-base text-ink-muted">{note.summary}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Chip>{SUBJECT_LABEL[note.subject]}</Chip>
          {note.difficulty && <Difficulty level={note.difficulty} />}
          {note.topic && <Chip>{note.topic}</Chip>}
          {note.source.datasetId && <Chip>{note.source.datasetId}</Chip>}
          <Chip>{note.sections.length} sections</Chip>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" aria-pressed={isFav} onClick={() => toggleBookmark(vnBookmark(note.id))}>
            <Star className={`h-4 w-4 ${isFav ? "fill-current text-warn" : ""}`} aria-hidden />{isFav ? "Favourite" : "Add to favourites"}
          </Button>
          <fieldset className="flex items-center gap-1">
            <legend className="sr-only">Paper style</legend>
            <span className="mr-1 text-xs text-ink-muted" aria-hidden>Paper</span>
            {PAPER_STYLES.map((p) => (
              <label key={p} className={`cursor-pointer rounded-control border px-2 py-1 text-xs has-[:focus-visible]:outline has-[:focus-visible]:outline-2 ${prefs.paper === p ? "border-[color:var(--color-border-strong)] bg-surface-soft text-ink" : "border-surface-border text-ink-muted hover:text-ink"}`}>
                <input type="radio" name="vn-paper" value={p} checked={prefs.paper === p} onChange={() => writePrefs({ paper: p })} className="sr-only" />
                {PAPER_LABEL[p]}
              </label>
            ))}
          </fieldset>
          {mounted && <Suspense fallback={null}><NoteDownloadMenu note={note} fullNote={fullNote} /></Suspense>}
        </div>
      </header>

      <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
        <Toc sections={sections} active={active} />
        <div className="min-w-0">
          <Player root={rootEl} sections={sections} contentKey={contentKey} autoplayAllowed={!fromServer} onSectionChange={setActive} />
          <article ref={setRootEl} data-vn-note={note.id} aria-label={`${note.title} notes`} className="mt-4">
            <Paper style={prefs.paper}>
              {shown.sections.map((s, i) => (
                <div key={s.id} id={`vn-${s.id}`} className="scroll-mt-[11rem]">
                  <NoteSectionView noteId={shown.id} section={s} index={i} revealSpoilers={revealSpoilers} onRevealSpoilers={onReveal} />
                </div>
              ))}
            </Paper>
          </article>
          {pySlug && !fullNote && (
            <PythonSolutionGate slug={pySlug} loading={revealSpoilers && !fullError} error={fullError} onReveal={onReveal} />
          )}
          <Related links={note.related} concepts={concepts} />
        </div>
      </div>
    </Container>
  );
}

function PythonSolutionGate({ slug, loading, error, onReveal }: { slug: string; loading: boolean; error: string | null; onReveal: () => void }) {
  return (
    <section className="mt-6 rounded-card border border-dashed border-surface-border p-4" aria-label="Solution notes" data-testid="vn-python-gate">
      <h2 className="font-display text-lg font-semibold text-ink">Solution notes</h2>
      {error ? <p className="mt-1 text-sm text-danger" role="alert">{error}</p>
        : loading ? <p className="mt-1 text-sm text-ink-muted" role="status">Loading the reference solution notes...</p>
        : <p className="mt-1 text-sm text-ink-muted">The reference solution, its trace and explanation stay hidden until you reveal them or pass the exercise.</p>}
      {!loading && !error && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={onReveal}><Eye className="h-4 w-4" aria-hidden />Reveal solution notes</Button>
          <Link to={`/practice/python/${slug}`} className="inline-flex items-center gap-1 px-2 text-sm text-ink underline underline-offset-2">Try the exercise first <ArrowRight className="h-4 w-4" aria-hidden /></Link>
        </div>
      )}
    </section>
  );
}

function Toc({ sections, active }: { sections: { id: string; heading: string }[]; active: number }) {
  const list = (
    <ol className="space-y-0.5 text-sm">
      {sections.map((s, i) => (
        <li key={s.id}>
          <a href={`#vn-${s.id}`} aria-current={i === active ? "location" : undefined}
            className={`flex gap-2 rounded px-2 py-1.5 hover:bg-hover/5 ${i === active ? "bg-surface-soft font-medium text-ink" : "text-ink-muted"}`}>
            <span className="w-5 shrink-0 font-mono text-xs tabular-nums text-ink-faint">{i + 1}</span><span className="min-w-0">{inlinePlain(s.heading)}</span>
          </a>
        </li>
      ))}
    </ol>
  );
  return (
    <nav aria-label="Sections" className="mb-4 lg:mb-0">
      <details className="rounded-card border border-surface-border p-2 lg:hidden">
        <summary className="cursor-pointer px-1 text-sm font-medium text-ink">Sections ({sections.length})</summary>
        <div className="mt-2">{list}</div>
      </details>
      <div className="sticky top-20 hidden max-h-[calc(100vh-6rem)] overflow-auto lg:block">
        <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wide text-ink-faint">Sections</p>
        {list}
      </div>
    </nav>
  );
}

const RELATED_GROUPS: { kind: RelatedLink["kind"]; title: string }[] = [
  { kind: "problem", title: "Practice problems" },
  { kind: "dataset", title: "Datasets" },
  { kind: "note", title: "Related notes" },
  { kind: "lesson", title: "Lessons" },
  { kind: "concept", title: "Concepts" },
];
function Related({ links, concepts = [] }: { links: RelatedLink[]; concepts?: RelatedConcept[] }) {
  if (!links.length && !concepts.length) return null;
  return (
    <section className="mb-16 mt-10" aria-labelledby="vn-related">
      <h2 id="vn-related" className="font-display text-xl font-bold text-ink">Related</h2>
      <div className="mt-3 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {/* agent E (klib): Knowledge Library concept notes related to this note (from its tags, topic and related notes). */}
        {concepts.length > 0 && (
          <div data-testid="klib-related">
            <h3 className="text-sm font-semibold text-ink-muted">Concept notes</h3>
            <ul className="mt-1">
              {concepts.map((c) => <li key={c.id} className="rule-b-row"><Link to={c.href} className="block px-1 py-2 text-sm text-ink hover:bg-hover/5" data-klib-related={c.id}>{c.title}</Link></li>)}
            </ul>
          </div>
        )}
        {RELATED_GROUPS.map((g) => {
          const items = links.filter((l) => l.kind === g.kind);
          if (!items.length) return null;
          return (
            <div key={g.kind}>
              <h3 className="text-sm font-semibold text-ink-muted">{g.title}</h3>
              <ul className="mt-1">
                {items.map((l) => (
                  <li key={l.href + l.label} className="rule-b-row"><Link to={l.id ? noteHref(l.id) : l.href} className="block px-1 py-2 text-sm text-ink hover:bg-hover/5">{l.label}</Link></li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
