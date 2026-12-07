import { Link } from "react-router-dom";
import { usePage } from "../SiteApp";
import { Container } from "../components/ui";
import { RowCount } from "../components/ledger";
import { Seo } from "../lib/seo";
import { useProgress } from "../lib/progress";
import { CASE_REF } from "../lib/lab/contract";
import { LabHead, linkClass } from "../components/lab6/shared/LabHead";
import { casePath, datasetHref, plural, type CaseIndexEntry, type WithLab } from "../components/lab6/shared/meta";
import { itemStatus } from "../components/lab6/shared/evidence";
import { useMounted } from "../components/lab6/shared/useMounted";
import { RelatedPractice } from "../components/lab/RelatedPractice";

const difficultyText = (d: CaseIndexEntry["difficulties"]) => (["Easy", "Medium", "Hard"] as const).map((x) => [x, d.filter((y) => y === x).length] as const).filter(([, n]) => n).map(([x, n]) => `${n} ${x.toLowerCase()}`).join(", ");

/** /lab/cases: every case study (metadata from page data, prerendered); your progress per case appears after mount. */
export function LabCasesPage() {
  const { data } = usePage();
  const cases = (data as WithLab).labCases ?? [];
  const mounted = useMounted();
  const progress = useProgress();
  return (
    <Container className="pb-16">
      <Seo title="SQL case studies" description="Business case studies on realistic datasets: write the SQL on a real PostgreSQL engine in your browser, checked against the reference result." path="/lab/cases" />
      <LabHead crumbs={[{ label: "Lab" }, { label: "Case studies" }]} eyebrow="Case studies" title="SQL case studies">
        <p className="mt-3 max-w-3xl leading-relaxed text-ink-muted">
          A stakeholder asks a business question; you answer it with SQL on one of the lab datasets. Every task runs on PostgreSQL (PGlite) in your browser and is checked against the result of a reference query on the same data. The case summary is written from your own passing results.
        </p>
      </LabHead>
      <RelatedPractice group="business-sql" current="/lab/cases" className="mb-6" />
      <ul className="rule-heavy" data-testid="lab-case-list">
        {cases.map((c) => {
          return (
            <li key={c.id} className="rule-row py-4">
              <Link to={casePath(c.id)} className="font-display text-lg font-bold text-ink hover:underline">{c.title}</Link>
              <p className="mt-1 font-mono text-xs tabular-nums text-ink-muted" data-testid="lab-case-counts">
                <Link to={datasetHref(c.dataset)} className={linkClass}>{c.dataset}</Link> dataset <span aria-hidden>·</span> {plural(c.tables.length, "table")} <span aria-hidden>·</span> {plural(c.tasks, "task")} ({difficultyText(c.difficulties)})
              </p>
              {mounted && <CaseProgress id={c.id} events={progress.events} />}
            </li>
          );
        })}
      </ul>
      <RowCount className="mt-2" count={cases.length} noun="case" />
    </Container>
  );
}

/** Passed tasks of one case, from the event log. The task ids are not in the index entry, so the refs are matched by prefix. */
function CaseProgress({ id, events }: { id: string; events: ReturnType<typeof useProgress>["events"] }) {
  const prefix = CASE_REF(id, "");
  const refs = [...new Set((events ?? []).filter((e) => e.ref.startsWith(prefix)).map((e) => e.ref))];
  const passed = refs.filter((r) => itemStatus(events, r).passed).length;
  if (!refs.length) return null;
  return <p className="mt-1 font-mono text-xs text-ink-muted" data-testid="lab-case-progress">{plural(passed, "task")} passed</p>;
}
