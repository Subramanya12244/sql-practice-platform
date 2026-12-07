import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BookX, CheckCircle2, RotateCcw } from "lucide-react";
import { usePage } from "../SiteApp";
import { Badge, ButtonLink, Card, Container, EmptyState, ErrorState, PageHeader, SectionHeader, Skeleton, Tabs } from "../components/ui";
import { StatCard } from "../components/Figure";
import { Seo } from "../lib/seo";
import { setMistakeUnderstood, useProgress } from "../lib/progress";
import { readStats, type PyStat } from "../lib/pyPractice";
import { HelpTooltip } from "../help/HelpTooltip";
import { isLabRef } from "../lib/lab/refs";
import { buildNotebook, filterNotebook, improvement, isRepeated, isRunOnly, recurring, retryHref, reviewTopicOf, topicReviewHref, type MistakeKind, type MistakeStatus, type NotebookLabItem, type NotebookRow, visualNoteHref } from "../lib/mistakes";

const STATUS: Record<MistakeStatus, { label: string; tone: "warn" | "success" | "neutral" }> = {
  open: { label: "Still open", tone: "warn" }, solved: { label: "Solved since", tone: "success" }, understood: { label: "Understood", tone: "neutral" },
};

function Row({ r, due }: { r: NotebookRow; due?: string }) {
  const note = visualNoteHref(r.path);
  return (
    <li data-help="mistake-row" className="rounded border border-surface-border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Link to={r.path} className="min-w-0 flex-1 font-medium text-ink hover:text-ink">{r.title}</Link>
        <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
        <HelpTooltip id="solved-vs-unsolved-mistake" label="What do Still open and Solved since mean?" />
      </div>
      <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="What went wrong">
        {r.categories.map((c) => <li key={c.category} className="rounded bg-surface-soft px-2 py-0.5 text-xs text-ink">{c.label} · {c.count}</li>)}
      </ul>
      <p className="mt-1.5 text-xs text-ink-muted">
        {r.count} failed attempt{r.count === 1 ? "" : "s"}{r.runErrors ? ` · ${r.runErrors} run error${r.runErrors === 1 ? "" : "s"}` : ""} · last {r.lastAt ? new Date(r.lastAt).toLocaleDateString() : "earlier"}
        {r.notes.length ? ` · ${r.notes.join(" · ")}` : ""}
        {isRepeated(r) ? " · repeated mistake" : ""}
        {due ? ` · next review ${due}` : ""}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {isLabRef(r.ref)
          ? <ButtonLink to={r.path} variant="secondary" size="sm"><RotateCcw className="h-3.5 w-3.5" aria-hidden /> Try it again in the lab</ButtonLink>
          : <ButtonLink to={retryHref(r.ref)} variant="secondary" size="sm"><RotateCcw className="h-3.5 w-3.5" aria-hidden /> Retry in a revision session</ButtonLink>}
        {note && <Link to={note} className="rounded border border-surface-border px-2.5 py-1 text-xs font-medium text-ink hover:border-ink/45">Visual notes</Link>}
        {r.status === "understood"
          ? <button type="button" onClick={() => setMistakeUnderstood(r.ref, false, r.seed)} className="rounded px-2.5 py-1 text-xs text-ink-muted hover:text-ink">Mark as not understood</button>
          : <button type="button" onClick={() => setMistakeUnderstood(r.ref, true, r.seed)} className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-medium text-ink hover:border-ink/45"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> I understand this now</button>}
      </div>
    </li>
  );
}

export function MistakeNotebookPage() {
  const { data } = usePage();
  const progress = useProgress();
  const [mounted, setMounted] = useState(false);
  const [pyStats, setPyStats] = useState<Record<string, PyStat>>({});
  const [kind, setKind] = useState<MistakeKind | "all">("all");
  const [topic, setTopic] = useState("all");
  const [status, setStatus] = useState<MistakeStatus | "all">("all");
  // Phase 6: the lab catalogue (titles of lab rows) is its own chunk, loaded after mount; without it lab rows use their ref.
  const [lab, setLab] = useState<readonly NotebookLabItem[] | null>(null);
  useEffect(() => {
    let live = true;
    setMounted(true); setPyStats(readStats());
    import("../lib/lab/items").then((m) => live && setLab(m.LAB_ITEMS), () => live && setLab([]));
    return () => { live = false; };
  }, []);
  const index = data.index ?? [];

  const all = useMemo(() => (mounted && lab && index.length ? buildNotebook({ index, exercises: data.exercises ?? [], progress, pyStats, lab }) : null), [mounted, lab, index, data.exercises, progress, pyStats]);
  const rows = useMemo(() => (all ? filterNotebook(all, { kind, topic, status }) : []), [all, kind, topic, status]);
  const topics = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of filterNotebook(all ?? [], { kind })) m.set(r.topic, r.topicLabel);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [all, kind]);
  // Audit C-07: rows with run errors only are exploring, not missed challenges. They are listed apart, below the groups.
  const runOnly = useMemo(() => rows.filter(isRunOnly), [rows]);
  const groups = useMemo(() => {
    const m = new Map<string, NotebookRow[]>();
    for (const r of rows.filter((x) => !isRunOnly(x))) m.set(`${r.kind === "sql" ? "SQL" : "Python"} · ${r.topicLabel}`, [...(m.get(`${r.kind === "sql" ? "SQL" : "Python"} · ${r.topicLabel}`) ?? []), r]);
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [rows]);
  const rec = useMemo(() => recurring(all ?? []), [all]);
  const imp = useMemo(() => improvement(all ?? []), [all]);

  return (
    <Container>
      <Seo title="Mistake notebook" description="Your wrong answers by topic, what kind of mistake each was, and whether you have fixed it." path="/mistakes" noindex />
      <PageHeader eyebrow="Dashboard" title="Mistake notebook" intro="Every challenge you got wrong, grouped by topic and by the kind of mistake. Only the kind and the count are saved, never your code." />
      {!index.length ? (
        <ErrorState title="The notebook could not load">The question list is unavailable. Reload the page to try again.</ErrorState>
      ) : !all ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading notebook"><Skeleton className="h-20" /><Skeleton className="h-40" /></div>
      ) : !all.length ? (
        <EmptyState icon={BookX} title="No mistakes recorded yet" action={<ButtonLink to="/questions" size="sm">Practise SQL</ButtonLink>}>
          When a submit or a check fails, it appears here with the kind of mistake. A clean notebook is a good sign.
        </EmptyState>
      ) : (
        <div className="space-y-6">
          <div data-help="mistakes-stats" className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Challenges missed" value={imp.missed} />
            <StatCard label="Fixed since" value={imp.fixed} hint={imp.missed ? `${Math.round((imp.fixed / imp.missed) * 100)}% of missed` : undefined} />
            <StatCard label="Still open" value={all.filter((r) => r.status === "open" && !isRunOnly(r)).length} />
            <StatCard label="Recurring kinds" value={rec.length} hint="same mistake on 2+ challenges" />
          </div>

          {rec.length > 0 && (
            <Card pad="md" as="section" aria-label="Recurring mistakes">
              <SectionHeader title="Recurring mistakes" description="The same kind of mistake on different challenges. Fixing these helps most." />
              <ul data-help="mistakes-recurring" className="mt-2 space-y-1.5 text-sm">
                {rec.map((x) => <li key={`${x.kind}:${x.category}`} className="flex flex-wrap items-center gap-2"><Badge tone={x.kind === "sql" ? "accent" : "neutral"}>{x.kind === "sql" ? "SQL" : "Python"}</Badge><span className="font-medium text-ink">{x.label}</span><span className="text-ink-muted">{x.count} times on {x.questions} challenges</span></li>)}
              </ul>
            </Card>
          )}

          <div data-help="mistakes-filters" className="flex flex-wrap items-center gap-3" role="group" aria-label="Filters">
            <Tabs label="Language" value={kind} onChange={(v) => { setKind(v); setTopic("all"); }} tabs={[{ id: "all", label: "All" }, { id: "sql", label: "SQL" }, { id: "python", label: "Python" }]} />
            <select aria-label="Topic" value={topic} onChange={(e) => setTopic(e.target.value)} className="rounded border border-surface-border bg-surface px-2 py-1.5 text-sm text-ink">
              <option value="all">All topics</option>
              {topics.map(([slug, label]) => <option key={slug} value={slug}>{label}</option>)}
            </select>
            <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as MistakeStatus | "all")} className="rounded border border-surface-border bg-surface px-2 py-1.5 text-sm text-ink">
              <option value="all">Any status</option><option value="open">Still open</option><option value="solved">Solved since</option><option value="understood">Understood</option>
            </select>
            <HelpTooltip id="mistake-category" label="What is a mistake category?" />
          </div>

          {!rows.length ? <p className="text-sm text-ink-muted" role="status">Nothing matches these filters.</p> : groups.map(([name, list]) => (
            <section key={name} data-help="mistakes-group" aria-label={name}>
              <h2 className="flex flex-wrap items-baseline gap-3 text-sm font-semibold text-ink">
                <span>{name} <span className="font-normal text-ink-faint">({list.length})</span></span>
                {reviewTopicOf(list[0]) && <Link to={topicReviewHref(reviewTopicOf(list[0])!)} className="text-xs font-normal text-ink-muted underline hover:text-ink">Revise this topic</Link>}
              </h2>
              <ul className="mt-2 space-y-2">{list.map((r) => <Row key={r.ref} r={r} due={progress.revision?.[r.ref]?.due} />)}</ul>
            </section>
          ))}

          {runOnly.length > 0 && (
            <section aria-label="Run errors while exploring">
              <h2 className="text-sm font-semibold text-ink">Run errors while exploring <span className="font-normal text-ink-faint">({runOnly.length})</span></h2>
              <p className="mt-1 text-xs text-ink-muted">A Run that raised an error, with no failed submit or check. Not counted as a missed challenge.</p>
              <ul className="mt-2 space-y-2">{runOnly.map((r) => <Row key={r.ref} r={r} due={progress.revision?.[r.ref]?.due} />)}</ul>
            </section>
          )}

          <section data-help="mistakes-improvement" aria-label="Improvement by topic">
            <SectionHeader title="Improvement" description="How many missed challenges in each topic are solved now." />
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {imp.topics.map((t) => <li key={`${t.label}`} className="flex justify-between rounded border border-surface-border px-3 py-2 text-sm"><span className="text-ink">{t.label}</span><span className="tabular-nums text-ink-muted">{t.fixed} of {t.missed} fixed</span></li>)}
            </ul>
          </section>
        </div>
      )}
    </Container>
  );
}
