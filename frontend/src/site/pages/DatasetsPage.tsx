import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { usePage } from "../SiteApp";
import { Container } from "../components/ui";
import { RowCount, SchemaEyebrow } from "../components/ledger";
import { Seo, breadcrumbs } from "../lib/seo";
import { CONTENT_COUNTS, numberWord } from "../lib/contentRegistry";
import { datasetPath, indexEntry, plural, totalRows, type DatasetIndexEntry, type WithDatasets } from "../components/lab6/datasets/meta";

const DESCRIPTION = "The lab datasets: original business data for the SQL case studies, debugging challenges, pipeline playground and capstone projects, with data dictionaries, schema diagrams, sample rows, documented outcomes with reference SQL, and CSV downloads.";

/**
 * /datasets. The list is metadata (titles, context, table and row counts) and is prerendered from page data. After a client-side
 * navigation the page data has no list (fetching every dataset would hold up the navigation), so it is loaded after mount.
 * The page holds no row data. It is a lazy chunk (components/lab6/datasets/DatasetRoutes.tsx); so are the loader and the JSON.
 */
export function DatasetsPage() {
  const { data } = usePage();
  const fromPage = (data as WithDatasets).labDatasets;
  const [loaded, setLoaded] = useState<DatasetIndexEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const entries = fromPage ?? loaded;

  useEffect(() => {
    if (fromPage) return;
    let live = true;
    setError(null);
    import("../lib/lab/datasets/loader")
      .then(({ datasetSlugs, loadDataset }) => Promise.all(datasetSlugs().map((s) => loadDataset(s))))
      .then((docs) => live && setLoaded(docs.map(indexEntry)))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [fromPage, attempt]);

  return (
    <Container className="pb-16">
      <Seo title="Datasets" description={DESCRIPTION} path="/datasets" jsonLd={[breadcrumbs([{ name: "Datasets", path: "/datasets" }])]} />
      <header className="pb-6 pt-10 sm:pt-14">
        <SchemaEyebrow className="mb-2">Lab</SchemaEyebrow>
        <h1 className="font-display text-h1 text-ink">Datasets</h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-ink-muted">
          The {CONTENT_COUNTS.labDatasets} lab datasets: realistic business data that the SQL case studies, debugging challenges, pipeline
          playground and capstone projects run on in your browser. Each dataset explains the situation behind it and states its licence
          and how it was made, and has a data dictionary, a schema diagram, sample rows, documented outcomes with their reference SQL, and
          a CSV download per table.
        </p>
        {/* Audit A-06: the playground's practice databases are a separate family, and four names repeat across the two. */}
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-muted">
          These are not the {numberWord(CONTENT_COUNTS.practiceDatabases)} practice databases of the{" "}
          <Link to="/playground" className="font-medium text-ink underline underline-offset-4 hover:text-ink-muted">SQL playground</Link>{" "}
          (Northwind and {numberWord(CONTENT_COUNTS.practiceDatabases - 1)} others). Where a name appears in both, such as HR or sales, the data is different.
        </p>
      </header>

      <section aria-labelledby="ds-all" className="rule-heavy pt-4">
        <h2 id="ds-all" className="sr-only">All datasets</h2>
        {entries ? (
          <>
            <ul data-testid="dataset-list">
              {entries.map((e) => <DatasetRow key={e.id} entry={e} />)}
            </ul>
            <RowCount className="rule-row pt-3" count={entries.length} noun="dataset" />
          </>
        ) : error ? (
          <div role="alert" className="py-4">
            <p className="font-mono text-sm text-danger">ERROR: the datasets could not be loaded</p>
            <p className="mt-1 text-sm text-ink-muted">{error}</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="mt-3 text-sm font-medium text-ink underline underline-offset-4">Try again</button>
          </div>
        ) : (
          <p aria-busy="true" className="min-h-[60vh] py-4 text-sm text-ink-muted">Loading the datasets...</p>
        )}
      </section>
    </Container>
  );
}

function DatasetRow({ entry: e }: { entry: DatasetIndexEntry }) {
  const titleId = `ds-${e.id}`;
  return (
    <li className="grid grid-cols-1 gap-x-8 gap-y-2 border-b border-surface-border py-5 first:pt-1 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div>
        <h3 id={titleId} className="font-display text-xl font-bold text-ink">
          <Link to={datasetPath(e.id)} className="underline decoration-[color:var(--color-border-strong)] underline-offset-4 hover:decoration-current">{e.title}</Link>
        </h3>
        <p className="mt-1 max-w-prose leading-relaxed text-ink-muted">{e.description}</p>
        <p className="mt-2 font-mono text-sm tabular-nums text-ink" data-testid="dataset-counts">
          {plural(e.tables.length, "table")} <span aria-hidden>·</span> {plural(totalRows(e), "row")} <span aria-hidden>·</span> {plural(e.outcomes, "outcome")}
        </p>
      </div>
      <ul className="self-start font-mono text-xs tabular-nums" aria-label={`Tables in ${e.title}`}>
        {e.tables.map((t) => (
          <li key={t.name} className="flex justify-between gap-4 py-0.5">
            <span className="text-ink-muted">{t.name}</span>
            <span className="text-ink-faint">{plural(t.rows, "row")}</span>
          </li>
        ))}
      </ul>
    </li>
  );
}
