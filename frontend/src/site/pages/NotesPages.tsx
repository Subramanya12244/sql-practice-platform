import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, CheckCircle2, ChevronLeft, ChevronRight, Circle, Search } from "lucide-react";
import { Icon } from "../components/Icon";
import { usePage } from "../SiteApp";
import { Markdown } from "../components/Markdown";
import { BookmarkButton, LevelBadge, Minutes, RelatedPanel } from "../components/LearnUi";
import { Container, PageHeader } from "../components/ui";
import { Seo, breadcrumbs, canonical, faqPage } from "../lib/seo";
import { guideFaq } from "../lib/frontmatter";
import { NOTE_CATEGORIES, headings } from "../lib/learning";
import { markNoteRead, recordVisit, useProgress } from "../lib/progress";
import { noteStatus } from "../lib/noteStatus";
import { useUrlFilter } from "../lib/useUrlFilter";
import { practiceLinks } from "../lib/notePractice";
import { FormatSwitcher } from "../components/dual/switcher/FormatSwitcher";

// The rule lives in lib/noteStatus.ts so the Learn hub shows the same status; re-exported for existing imports.
export { noteStatus };

function StatusIcon({ s }: { s: ReturnType<typeof noteStatus> }) {
  if (s === "learned") return <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-label="Learned" />;
  if (s === "read") return <CheckCircle2 className="h-4 w-4 shrink-0 text-ink-muted" aria-label="Read" />;
  return <Circle className="h-4 w-4 shrink-0 text-ink-faint" aria-label="Not read" />;
}

type NoteSubject = "all" | "sql" | "de";
const SUBJECTS: { id: NoteSubject; label: string }[] = [
  { id: "all", label: "All subjects" },
  { id: "sql", label: "SQL" },
  { id: "de", label: "Python and data engineering" },
];
const parseSubject = (search: string): NoteSubject => {
  const v = new URLSearchParams(search).get("subject");
  return v === "sql" || v === "de" ? v : "all";
};
const serializeSubject = (v: NoteSubject) => (v === "all" ? "" : `?subject=${v}`);
const GROUP_OF = new Map(NOTE_CATEGORIES.map((c) => [c.slug, c.group]));

/**
 * `/notes`: every theory note, SQL and the data engineering tracks (audit A-02, decision D2: "Theory notes" with a subject
 * filter; the route and the list are unchanged). Counts come from the page's own note list, split by NOTE_CATEGORIES group.
 */
export function NotesIndexPage() {
  const { data } = usePage();
  const notes = data.notes ?? [];
  const progress = useProgress();
  const [q, setQ] = useState("");
  const [subject, setSubject] = useUrlFilter<NoteSubject>("all", parseSubject, serializeSubject);
  const needle = q.trim().toLowerCase();
  const inSubject = subject === "all" ? notes : notes.filter((n) => GROUP_OF.get(n.category) === subject);
  const shown = needle ? inSubject.filter((n) => `${n.title} ${n.description} ${n.category}`.toLowerCase().includes(needle)) : inSubject;
  const readCount = notes.filter((n) => progress.read?.[n.slug]).length;
  const sqlCount = notes.filter((n) => GROUP_OF.get(n.category) === "sql").length;
  const countOf = (id: NoteSubject) => (id === "all" ? notes.length : id === "sql" ? sqlCount : notes.length - sqlCount);

  return (
    <Container>
      <Seo
        title="Theory Notes — SQL, Python and Data Engineering"
        description="Structured theory notes for SQL, Python and data engineering (ETL, warehousing, Spark, Airflow, dbt, cloud): definitions, syntax, runnable examples, common mistakes and interview questions."
        path="/notes"
        jsonLd={[breadcrumbs([{ name: "Home", path: "/" }, { name: "Notes", path: "/notes" }])]}
      />
      <PageHeader
        eyebrow="Theory notes"
        title="Theory notes"
        intro={`${notes.length} topics, beginner to expert: ${sqlCount} on SQL with runnable PostgreSQL examples, and ${notes.length - sqlCount} on Python and the data engineering tracks. Each has examples and interview questions. You've read ${readCount}.`}
      />
      <p className="-mt-2 mb-4 text-sm text-ink-muted" data-testid="study-materials">More study materials: <Link to="/knowledge-library" className="text-ink underline underline-offset-2 hover:text-accent">Knowledge Library</Link> · <Link to="/visual-notes" className="text-ink underline underline-offset-2 hover:text-accent">Visual Notes</Link> · <Link to="/shortcuts" className="text-ink underline underline-offset-2 hover:text-accent">Shortcuts &amp; cheat sheets</Link> · <Link to="/mindmaps" className="text-ink underline underline-offset-2 hover:text-accent">Mind maps</Link> · <Link to="/study-notes" className="text-ink underline underline-offset-2 hover:text-accent">My solved-problem PDFs</Link></p>
      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3">
        <label className="relative block w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-faint" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter notes…" aria-label="Filter notes"
            className="w-full rounded border border-surface-border bg-surface py-2 pl-9 pr-3 text-sm text-ink" />
        </label>
        <div role="group" aria-label="Subject" className="flex flex-wrap gap-2">
          {SUBJECTS.map((s) => (
            <button key={s.id} type="button" aria-pressed={subject === s.id} onClick={() => setSubject(s.id)}
              className={`rounded border px-3 py-1.5 text-sm ${subject === s.id ? "border-ink bg-ink text-surface" : "border-surface-border text-ink hover:bg-hover/5"}`}>
              {s.label} <span className="font-mono text-xs tabular-nums opacity-80">({countOf(s.id)})</span>
            </button>
          ))}
        </div>
      </div>
      {NOTE_CATEGORIES.map((c) => {
        const group = shown.filter((n) => n.category === c.slug);
        if (!group.length) return null;
        const done = group.filter((n) => progress.read?.[n.slug]).length;
        return (
          <section key={c.slug} className="mb-8" aria-labelledby={`cat-${c.slug}`}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 id={`cat-${c.slug}`} className="font-display text-xl font-bold text-ink">{c.label}</h2>
              <span className="text-xs text-ink-faint">{done}/{group.length} read</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden bg-surface-soft" aria-hidden>
              <div className="h-full bg-accent" style={{ width: `${(100 * done) / group.length}%` }} />
            </div>
            <ul className="mt-3">
              {group.map((n) => (
                <li key={n.slug} className="rule-b-row">
                  <Link to={`/notes/${n.slug}`} className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 hover:bg-hover/5 sm:grid-cols-[1.25rem_minmax(0,1fr)_8rem_4.5rem]">
                    <StatusIcon s={noteStatus(n, progress)} />
                    <span className="min-w-0 font-medium text-ink">{n.title}<span className="mt-1 block sm:hidden"><LevelBadge level={n.difficulty} /></span></span>
                    <span className="hidden sm:block"><LevelBadge level={n.difficulty} /></span>
                    <span className="justify-self-end font-mono text-xs tabular-nums text-ink-faint"><Minutes n={n.minutes} /></span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="row-count mt-2">({group.length} {group.length === 1 ? "note" : "notes"})</p>
          </section>
        );
      })}
      {!shown.length && <p className="text-ink-muted">{needle ? <>No notes match “{q}”.</> : "No notes in this subject."}</p>}
    </Container>
  );
}

export function NotePage() {
  const { data } = usePage();
  const n = data.note!;
  const all = data.notes ?? [];
  const progress = useProgress();
  const path = `/notes/${n.slug}`;
  const toc = headings(n.body);
  const isRead = Boolean(progress.read?.[n.slug]);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => recordVisit(`note:${n.slug}`, n.title, path), [n.slug, n.title, path]);

  // Highlight the last section heading that has scrolled past the header.
  useEffect(() => {
    const ids = toc.map((t) => t.id);
    let frame = 0;
    const update = () => {
      frame = 0;
      let current: string | null = ids[0] ?? null;
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top < 120) current = id;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [n.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const bySlug = (s: string) => all.find((x) => x.slug === s);
  const prereqs = n.prerequisites.map(bySlug).filter((x) => x !== undefined);
  const related = n.related.map(bySlug).filter((x) => x !== undefined);
  const patterns = n.patterns.map((s) => data.patterns?.find((p) => p.slug === s)).filter((x) => x !== undefined);
  const guides = n.guides.map((s) => data.guides?.find((g) => g.slug === s)).filter((x) => x !== undefined);
  const questions = n.questions.map((num) => data.index.find((q) => q.number === num)).filter((x) => x !== undefined);
  const hands = practiceLinks(n, data.projects ?? [], data.exercises ?? []);
  const inCat = all.filter((x) => x.category === n.category);
  const pos = inCat.findIndex((x) => x.slug === n.slug);
  const prev = inCat[pos - 1];
  const next = inCat[pos + 1];
  const category = NOTE_CATEGORIES.find((c) => c.slug === n.category);
  const faq = guideFaq(n.body);

  const jsonLd: object[] = [
    breadcrumbs([
      { name: "Home", path: "/" },
      { name: "Notes", path: "/notes" },
      { name: n.title, path },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      headline: `${n.title} in SQL`,
      description: n.description,
      url: canonical(path),
      proficiencyLevel: n.difficulty,
      timeRequired: `PT${n.minutes}M`,
      version: String(n.version),
      inLanguage: "en",
    },
  ];
  if (faq.length) jsonLd.push(faqPage(faq));

  return (
    <Container wide className="pt-6">
      <Seo title={`${n.title} — SQL Notes`} description={n.description} path={path} type="article" jsonLd={jsonLd} />
      <div className="grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)_260px]">
        <aside className="hidden lg:block">
          <nav aria-label="On this page" className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto text-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-faint">On this page</p>
            <ul className="mt-2 space-y-1 border-l border-surface-border">
              {toc.map((t) => (
                <li key={t.id}>
                  <a href={`#${t.id}`} className={`-ml-px block border-l-2 py-0.5 pl-3 ${active === t.id ? "border-ink text-ink underline underline-offset-2" : "border-transparent text-ink-muted hover:text-ink"}`}>
                    {t.text}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <article className="min-w-0 max-w-3xl">
          <nav aria-label="Breadcrumb" className="text-sm text-ink-faint">
            <Link to="/notes" className="hover:text-ink">Notes</Link>
            <span className="mx-1.5">/</span>
            <Link to={`/notes#cat-${n.category}`} className="hover:text-ink">{category?.label ?? n.category}</Link>
          </nav>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">{n.title}</h1>
          <FormatSwitcher sourceId={`note:${n.slug}`} current="printed" />
          <p className="mt-2 text-ink-muted">{n.description}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <LevelBadge level={n.difficulty} />
            <Minutes n={n.minutes} />
            <BookmarkButton itemKey={`note:${n.slug}`} label="note" />
          </div>
          {prereqs.length > 0 && (
            <p className="mt-4 rounded border border-surface-border bg-surface-raised px-4 py-2 text-sm text-ink-muted">
              <strong className="text-ink">Before this:</strong>{" "}
              {prereqs.map((p, i) => (
                <span key={p.slug}>
                  <Link to={`/notes/${p.slug}`} className="text-ink underline">{p.title}</Link>
                  {progress.read?.[p.slug] ? <Icon icon={Check} size="inline" label="Read" className="ml-1 inline text-success" /> : null}
                  {i < prereqs.length - 1 ? ", " : ""}
                </span>
              ))}
            </p>
          )}

          <Markdown source={n.body} className="mt-6" />

          <div className="mt-10 flex flex-wrap items-center gap-3 rounded-card border border-surface-border bg-surface-raised p-4">
            <button
              type="button"
              onClick={() => markNoteRead(n.slug, !isRead)}
              className={`rounded px-4 py-2 text-sm font-semibold ${isRead ? "border border-success/40 text-success" : "bg-ink text-surface"}`}
            >
              {isRead ? <span className="inline-flex items-center gap-1.5"><Icon icon={Check} size="inline" />Marked as read</span> : "Mark as read"}
            </button>
            {questions[0] && (
              <Link to={`/questions/${questions[0].slug}`} className="text-sm font-medium text-ink hover:underline">
                Practice it: Q{questions[0].number} {questions[0].title} →
              </Link>
            )}
          </div>

          {hands.length > 0 && (
            <section aria-labelledby="hands-on" className="mt-6 rounded-card border border-surface-border bg-surface-raised p-4">
              <h2 id="hands-on" className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Hands-on practice</h2>
              <ul className="mt-2 space-y-1 text-sm">
                {hands.map((l) => (
                  <li key={l.to}>
                    <Link to={l.to} className="font-medium text-ink hover:underline">{l.title}</Link>
                    <span className="ml-2 text-xs text-ink-muted">{l.kind}{l.meta ? ` · ${l.meta}` : ""}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <nav className="mt-8 flex justify-between gap-4 text-sm" aria-label="Notes in this category">
            {prev ? <Link to={`/notes/${prev.slug}`} className="inline-flex items-center gap-1 text-ink hover:underline"><ChevronLeft className="h-4 w-4" aria-hidden /> {prev.title}</Link> : <span />}
            {next && <Link to={`/notes/${next.slug}`} className="inline-flex items-center gap-1 text-ink hover:underline">{next.title} <ChevronRight className="h-4 w-4" aria-hidden /></Link>}
          </nav>
        </article>

        <aside className="lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto">
          <RelatedPanel
            notes={related}
            patterns={patterns}
            guides={guides}
            maps={data.relatedMaps ?? []}
            questions={questions}
            solved={(num) => Boolean(progress.questions[num]?.solvedAt)}
          />
        </aside>
      </div>
    </Container>
  );
}
