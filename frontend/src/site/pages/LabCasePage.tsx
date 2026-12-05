import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { usePage } from "../SiteApp";
import { Container, Button } from "../components/ui";
import { RowCount, SchemaEyebrow } from "../components/ledger";
import { Seo, breadcrumbs } from "../lib/seo";
import { useProgress } from "../lib/progress";
import { CASE_REF, type CaseStudyDoc } from "../lib/lab/contract";
import { LabHead, LabNotFound, LabSection, linkClass } from "../components/lab6/shared/LabHead";
import { caseMeta, casePath, datasetHref, plural, type CaseMeta, type WithLab } from "../components/lab6/shared/meta";
import { InlineText } from "../components/lab6/shared/LabUi";
import { itemStatus } from "../components/lab6/shared/evidence";
import { useMounted } from "../components/lab6/shared/useMounted";
import { CaseTaskPanel } from "../components/lab6/cases/CaseTaskPanel";
import { CaseSummary } from "../components/lab6/cases/CaseSummary";

type Load = { id: string; doc: CaseStudyDoc | null; missing: boolean; error: string | null };

/**
 * /lab/cases/:id (a lazy chunk; see components/lab6/LabRoutes.tsx). The head (problem, tables, objectives, task titles and prompts) is
 * metadata from page data and is prerendered. The case content (references, hints, explanations, findings) and the dataset load after
 * mount; the dataset is registered with the existing PGlite worker.
 */
export function LabCasePage() {
  const { data, params } = usePage();
  const id = params.id ?? "";
  const fromPage = (data as WithLab).labCase;
  const [load, setLoad] = useState<Load>({ id, doc: null, missing: false, error: null });
  const [pgId, setPgId] = useState<string | null>(null);
  const [dsError, setDsError] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [passing, setPassing] = useState<Record<string, unknown[][]>>({});
  const mounted = useMounted();
  const progress = useProgress();

  useEffect(() => {
    let live = true;
    setLoad({ id, doc: null, missing: false, error: null });
    setPgId(null);
    setPassing({});
    setActive(null);
    import("../lib/lab/content")
      .then(async ({ caseIds, loadCase }) => {
        if (!caseIds().includes(id)) return live && setLoad({ id, doc: null, missing: true, error: null });
        const doc = await loadCase(id);
        if (!live) return;
        setLoad({ id, doc, missing: false, error: null });
        const { prepareDataset } = await import("../components/lab6/shared/labSql");
        const pg = await prepareDataset(doc.dataset);
        if (live) setPgId(pg);
      })
      .catch((e: unknown) => {
        if (!live) return;
        const message = e instanceof Error ? e.message : String(e);
        setLoad((l) => (l.doc ? l : { id, doc: null, missing: false, error: message }));
        setDsError(message);
      });
    return () => {
      live = false;
    };
  }, [id]);

  const doc = load.id === id ? load.doc : null;
  const meta: CaseMeta | null = fromPage?.id === id ? fromPage : doc ? caseMeta(doc) : null;
  const path = casePath(id);

  // First task not yet passed opens by default, once the content and the event log are available.
  useEffect(() => {
    if (!doc || active !== null) return;
    const first = doc.tasks.find((t) => !itemStatus(progress.events, CASE_REF(doc.id, t.id)).passed) ?? doc.tasks[0];
    setActive(first?.id ?? null);
  }, [doc, active, progress.events]);

  const onPassed = useCallback((taskId: string, rows: unknown[][]) => setPassing((p) => ({ ...p, [taskId]: rows })), []);

  if (load.missing && !meta) {
    return (
      <Container>
        <Seo title="Case study not found" description="This case study does not exist." path={path} noindex />
        <LabNotFound kind="case study" id={id} back="/lab/cases" backLabel="All case studies" />
      </Container>
    );
  }

  return (
    <Container className="pb-16">
      <Seo
        title={meta ? `${meta.title}: SQL case study` : "SQL case study"}
        description={meta ? meta.objectives.join(" ") : "A SQL case study on a realistic dataset."}
        path={path}
        jsonLd={meta ? [breadcrumbs([{ name: "Case studies", path: "/lab/cases" }, { name: meta.title, path }])] : []}
      />
      {meta ? (
        <>
          <LabHead crumbs={[{ label: "Case studies", to: "/lab/cases" }, { label: meta.title }]} eyebrow="Case study" title={meta.title}>
            <p className="mt-4 font-mono text-sm tabular-nums text-ink-muted">
              <Link to={datasetHref(meta.dataset)} className={linkClass}>{meta.dataset}</Link> dataset <span aria-hidden>·</span> {plural(meta.taskList.length, "task")}
            </p>
          </LabHead>
          <section aria-labelledby="case-problem" className="rule-heavy grid grid-cols-1 gap-8 pt-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div>
              <h2 id="case-problem" className="font-display text-xl font-bold text-ink">The problem</h2>
              <p className="mt-2 max-w-prose leading-relaxed text-ink" data-testid="case-problem">{meta.problem}</p>
              <h3 className="mt-6 font-display text-base font-bold text-ink">Objectives</h3>
              <ol className="mt-2 max-w-prose list-decimal space-y-1 pl-5 leading-relaxed text-ink">
                {meta.objectives.map((o) => <li key={o}>{o}</li>)}
              </ol>
              <RowCount className="mt-2" count={meta.objectives.length} noun="objective" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-ink">Tables</h3>
              <ul className="mt-2" aria-label="Tables this case uses">
                {meta.tables.map((t) => (
                  <li key={t} className="rule-row py-1.5">
                    <Link to={`${datasetHref(meta.dataset)}#table-${t}`} className={`font-mono text-sm ${linkClass}`}>{t}</Link>
                  </li>
                ))}
              </ul>
              <RowCount className="mt-1" count={meta.tables.length} noun="table" />
              <p className="mt-3 text-xs text-ink-muted">Each table name opens its data dictionary and sample rows on the dataset page.</p>
            </div>
          </section>

          <LabSection id="case-tasks" eyebrow="Tasks" title="Tasks, in order" intro="Run shows your result without grading it. Check compares it with the reference query's result on the same data and counts as an attempt.">
            {dsError && !load.error && (
              <div role="alert" className="mb-4">
                <p className="font-mono text-sm text-danger">ERROR: the dataset could not be loaded</p>
                <p className="text-sm text-ink-muted">{dsError}</p>
              </div>
            )}
            <ol className="space-y-2" data-testid="case-task-list">
              {meta.taskList.map((t, i) => {
                const full = doc?.tasks.find((x) => x.id === t.id);
                const st = mounted && doc ? itemStatus(progress.events, CASE_REF(doc.id, t.id)) : null;
                const open = active === t.id && full;
                return (
                  <li key={t.id} className="rule-row py-4" data-testid={`case-task-${t.id}`}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <h3 className="font-display text-base font-bold text-ink"><span className="font-mono text-ink-faint">{String(i + 1).padStart(2, "0")}</span> {t.title}</h3>
                      <span className="font-mono text-xs text-ink-muted">
                        {t.difficulty}
                        {st && (st.passed ? <span className="text-success"> · <span aria-hidden>✓ </span>passed{st.assisted ? " (assisted)" : ""}</span> : st.attempts ? ` · ${st.attempts} tried, not passed` : "")}
                      </span>
                    </div>
                    <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink"><InlineText text={t.prompt} /></p>
                    {full && !open && <Button variant="secondary" size="sm" className="mt-3" onClick={() => setActive(t.id)} data-testid={`case-open-${t.id}`}>Work on this task</Button>}
                    {open && full && doc && <CaseTaskPanel caseId={doc.id} task={full} index={i} pgId={pgId} onPassed={onPassed} />}
                  </li>
                );
              })}
            </ol>
            <RowCount className="mt-2" count={meta.taskList.length} noun="task" />
            {!doc && <p className="mt-3 text-sm text-ink-muted" aria-busy={!load.error}>{load.error ? `ERROR: the case could not be loaded: ${load.error}` : "Loading the editor and the dataset..."}</p>}
          </LabSection>

          {doc && (
            <LabSection id="case-summary" eyebrow="Summary" title="What your analysis shows" intro="Written only from your own passing results in this visit. A task you have not passed (or passed in an earlier visit) leaves its line open until you check it again.">
              <CaseSummary doc={doc} passing={passing} />
            </LabSection>
          )}
        </>
      ) : (
        <h1 className="pt-12 font-display text-h1 text-ink">SQL case study</h1>
      )}
      <SchemaEyebrow className="mt-12">More</SchemaEyebrow>
      <p className="text-sm"><Link to="/lab/cases" className={linkClass}>All case studies</Link> <span aria-hidden>·</span> <Link to="/lab/debug" className={linkClass}>Debugging challenges</Link></p>
    </Container>
  );
}
