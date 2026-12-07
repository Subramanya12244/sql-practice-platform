import { useState } from "react";
import { Link } from "react-router-dom";
import { usePage } from "../SiteApp";
import { Container } from "../components/ui";
import { RowCount } from "../components/ledger";
import { Seo } from "../lib/seo";
import { useProgress } from "../lib/progress";
import { DEBUG_REF } from "../lib/lab/contract";
import { LabHead, linkClass } from "../components/lab6/shared/LabHead";
import { datasetHref, debugPath, type DebugIndexEntry, type WithLab } from "../components/lab6/shared/meta";
import { itemStatus } from "../components/lab6/shared/evidence";
import { useMounted } from "../components/lab6/shared/useMounted";
import { RelatedPractice } from "../components/lab/RelatedPractice";

type Filter = "all" | DebugIndexEntry["lang"];
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "sql", label: "SQL" },
  { id: "python", label: "Python" },
];

/** /lab/debug: every debugging challenge (metadata from page data, prerendered), filtered by language; your status after mount. */
export function LabDebugIndexPage() {
  const { data } = usePage();
  const all = (data as WithLab).labDebugs ?? [];
  const [filter, setFilter] = useState<Filter>("all");
  const mounted = useMounted();
  const progress = useProgress();
  const shown = all.filter((d) => filter === "all" || d.lang === filter);
  return (
    <Container className="pb-16">
      <Seo title="Debugging challenges" description="Broken SQL and Python/Pandas on realistic data: run it, find the bug, fix it, and pass checks on a second data set or hidden tests." path="/lab/debug" />
      <LabHead crumbs={[{ label: "Lab" }, { label: "Debugging challenges" }]} eyebrow="Debugging" title="Debugging challenges">
        <p className="mt-3 max-w-3xl leading-relaxed text-ink-muted">
          Someone noticed that a query or a script gives the wrong answer. You start from their code, run it to see what goes wrong, and fix it. SQL fixes are checked on the dataset and on a second, altered copy of it; Python fixes on visible and hidden tests. Failed checks go to your <Link to="/mistakes" className={linkClass}>Mistake Notebook</Link>.
        </p>
      </LabHead>
      <RelatedPractice group="debugging" current="/lab/debug" className="mb-6" />
      <div role="group" aria-label="Filter by language" className="rule-heavy flex flex-wrap gap-x-5 gap-y-1 pt-3" data-testid="debug-filter">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`border-b-2 py-1 font-mono text-sm ${filter === f.id ? "border-[color:rgb(var(--color-ink))] text-ink" : "border-transparent text-ink-muted hover:text-ink"}`}
          >
            {f.label} ({f.id === "all" ? all.length : all.filter((d) => d.lang === f.id).length})
          </button>
        ))}
      </div>
      <ul className="mt-2" data-testid="debug-list">
        {shown.map((d) => {
          const st = mounted ? itemStatus(progress.events, DEBUG_REF(d.id)) : null;
          return (
            <li key={d.id} className="rule-row flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3" data-lang={d.lang}>
              <div className="min-w-0">
                <Link to={debugPath(d.id)} className="font-medium text-ink hover:underline">{d.title}</Link>
                <p className="mt-0.5 font-mono text-xs text-ink-muted">
                  {d.lang === "sql" ? "SQL" : "Python"} <span aria-hidden>·</span> {d.difficulty}
                  {d.dataset && <> <span aria-hidden>·</span> <Link to={datasetHref(d.dataset)} className={linkClass}>{d.dataset}</Link></>}
                </p>
              </div>
              {st && (st.passed || st.attempts > 0) && (
                <span className={`font-mono text-xs ${st.passed ? "text-success" : "text-ink-muted"}`} data-testid="debug-item-status">
                  {st.passed ? <><span aria-hidden>✓ </span>fixed{st.assisted ? " (assisted)" : ""}</> : `${st.attempts} tried, not fixed`}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <RowCount className="mt-2" count={shown.length} noun="challenge" />
    </Container>
  );
}
