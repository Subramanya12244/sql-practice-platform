import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { usePage } from "../SiteApp";
import { Container } from "../components/ui";
import { SchemaEyebrow } from "../components/ledger";
import { Seo, breadcrumbs } from "../lib/seo";
import type { DebugChallengeDoc } from "../lib/lab/contract";
import { LabHead, LabNotFound, LabSection, linkClass } from "../components/lab6/shared/LabHead";
import { datasetHref, debugMeta, debugPath, type DebugMeta, type WithLab } from "../components/lab6/shared/meta";
import { DebugWorkbench } from "../components/lab6/debug/DebugWorkbench";

type Load = { id: string; doc: DebugChallengeDoc | null; missing: boolean; error: string | null };

export const langLabel = (l: DebugChallengeDoc["lang"]) => (l === "sql" ? "SQL" : "Python");

/**
 * /lab/debug/:id (a lazy chunk; see components/lab6/LabRoutes.tsx). The brief is prerendered from page data. The broken code, the
 * checks, the hints, the symptom, the fix and the root cause load after mount (lib/lab/content.ts).
 */
export function LabDebugPage() {
  const { data, params } = usePage();
  const id = params.id ?? "";
  const fromPage = (data as WithLab).labDebug;
  const [load, setLoad] = useState<Load>({ id, doc: null, missing: false, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setLoad({ id, doc: null, missing: false, error: null });
    import("../lib/lab/content")
      .then(async ({ debugIds, loadDebug }) => {
        if (!debugIds().includes(id)) return live && setLoad({ id, doc: null, missing: true, error: null });
        const doc = await loadDebug(id);
        if (live) setLoad({ id, doc, missing: false, error: null });
      })
      .catch((e: unknown) => live && setLoad({ id, doc: null, missing: false, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      live = false;
    };
  }, [id, attempt]);

  const doc = load.id === id ? load.doc : null;
  const meta: DebugMeta | null = fromPage?.id === id ? fromPage : doc ? debugMeta(doc) : null;
  const path = debugPath(id);

  if (load.missing && !meta) {
    return (
      <Container>
        <Seo title="Debugging challenge not found" description="This debugging challenge does not exist." path={path} noindex />
        <LabNotFound kind="debugging challenge" id={id} back="/lab/debug" backLabel="All debugging challenges" />
      </Container>
    );
  }

  return (
    <Container className="pb-16">
      <Seo
        title={meta ? `${meta.title}: ${langLabel(meta.lang)} debugging challenge` : "Debugging challenge"}
        description={meta ? meta.brief : "Fix broken code on realistic data."}
        path={path}
        jsonLd={meta ? [breadcrumbs([{ name: "Debugging challenges", path: "/lab/debug" }, { name: meta.title, path }])] : []}
      />
      {meta ? (
        <>
          <LabHead crumbs={[{ label: "Debugging challenges", to: "/lab/debug" }, { label: meta.title }]} eyebrow={`Debugging · ${langLabel(meta.lang)}`} title={meta.title}>
            <p className="mt-4 font-mono text-sm text-ink-muted">
              {langLabel(meta.lang)} <span aria-hidden>·</span> {meta.difficulty}
              {meta.dataset && <> <span aria-hidden>·</span> <Link to={datasetHref(meta.dataset)} className={linkClass}>{meta.dataset}</Link> dataset</>}
            </p>
          </LabHead>
          <section aria-labelledby="debug-brief" className="rule-heavy pt-5">
            <h2 id="debug-brief" className="font-display text-xl font-bold text-ink">The brief</h2>
            <p className="mt-2 max-w-prose leading-relaxed text-ink" data-testid="debug-brief">{meta.brief}</p>
          </section>
          <LabSection id="debug-work" eyebrow="Fix it" title="Run it, find the bug, fix it" intro="The code below is the broken version. Run shows what it does now. Check runs your fix against the reference fix (and, for SQL, again on a second data set; for Python, on hidden tests) and counts as an attempt.">
            {doc ? (
              <DebugWorkbench doc={doc} />
            ) : load.error ? (
              <div role="alert">
                <p className="font-mono text-sm text-danger">ERROR: the challenge could not be loaded</p>
                <p className="text-sm text-ink-muted">{load.error}</p>
                <button type="button" onClick={() => setAttempt((n) => n + 1)} className="mt-2 text-sm font-medium text-ink underline underline-offset-4">Try again</button>
              </div>
            ) : (
              <p className="min-h-[300px] text-sm text-ink-muted" aria-busy>Loading the broken code...</p>
            )}
          </LabSection>
        </>
      ) : (
        <h1 className="pt-12 font-display text-h1 text-ink">Debugging challenge</h1>
      )}
      <SchemaEyebrow className="mt-12">More</SchemaEyebrow>
      <p className="text-sm"><Link to="/lab/debug" className={linkClass}>All debugging challenges</Link> <span aria-hidden>·</span> <Link to="/lab/cases" className={linkClass}>Case studies</Link> <span aria-hidden>·</span> <Link to="/mistakes" className={linkClass}>Mistake Notebook</Link></p>
    </Container>
  );
}
