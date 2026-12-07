import { Link } from "react-router-dom";
import { Container } from "../components/ui";
import { RowCount } from "../components/ledger";
import { Seo } from "../lib/seo";
import { scenarios } from "../lib/lab/pipeline";
import { LabHead, linkClass } from "../components/lab6/shared/LabHead";
import { PipelineWorkbench } from "../components/lab6/pipeline/PipelineWorkbench";
import { STAGE_LABEL } from "../components/lab6/pipeline/StageList";
import { useMounted } from "../components/lab6/shared/useMounted";
import { STAGE_ORDER } from "../lib/lab/contract";
import { RelatedPractice } from "../components/lab/RelatedPractice";

/**
 * /lab/pipeline (a lazy chunk; see components/lab6/LabRoutes.tsx). The head and the scenario briefs prerender; the dataset, the messy
 * sample, the editors and every stage result exist only after mount. Stage states come only from the runner's StageResult values.
 */
export function LabPipelinePage() {
  const list = scenarios();
  const mounted = useMounted();
  return (
    <Container className="pb-16">
      <Seo title="Pipeline playground" description="Extract, validate, transform, load and analyse a messy file with real SQL or Python in your browser; every stage passes only when its checks pass." path="/lab/pipeline" />
      <LabHead crumbs={[{ label: "Lab" }, { label: "Pipeline playground" }]} eyebrow="Pipeline" title="Pipeline playground">
        <p className="mt-3 max-w-3xl leading-relaxed text-ink-muted">
          A messy export goes through five stages: {STAGE_ORDER.map((s) => STAGE_LABEL[s]).join(", ")}. Each one runs real code (PostgreSQL in PGlite, or Python in Pyodide) and passes only when its checks pass. A failed stage stops the run; the stages after it show what blocked them. The source tables come from the <Link to="/datasets" className={linkClass}>lab datasets</Link>.
        </p>
      </LabHead>
      <RelatedPractice group="data-quality" current="/lab/pipeline" className="mb-6" />
      <ul className="rule-heavy" aria-label="Scenarios" data-testid="pipe-scenarios">
        {list.map((s) => (
          <li key={s.id} className="rule-row py-3">
            <p className="font-medium text-ink">{s.title}</p>
            <p className="mt-0.5 max-w-3xl text-sm text-ink-muted">{s.brief}</p>
            <p className="mt-0.5 font-mono text-xs text-ink-faint">{s.dataset}.{s.table}</p>
          </li>
        ))}
      </ul>
      <RowCount className="mt-1" count={list.length} noun="scenario" />
      <div className="mt-10">
        {mounted ? <PipelineWorkbench list={list} /> : <p className="rule-heavy min-h-[400px] pt-4 text-sm text-ink-muted">Loading the playground...</p>}
      </div>
    </Container>
  );
}
