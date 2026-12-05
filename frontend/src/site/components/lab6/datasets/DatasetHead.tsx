import { Link } from "react-router-dom";
import { Breadcrumbs } from "../../ui";
import { RowCount, SchemaEyebrow } from "../../ledger";
import { plural, totalRows, type DatasetMeta } from "./meta";

export const tableAnchor = (name: string) => `table-${name}`;

/**
 * The prerendered part of a dataset page: title, context, objectives, licence and the table list with row counts. Metadata only,
 * never a row of data (the rows, dictionary, diagram and outcomes load after mount in pages/DatasetDetailPage).
 */
export function DatasetHead({ meta }: { meta: DatasetMeta }) {
  const rows = totalRows(meta);
  return (
    <>
      <header className="pb-6 pt-8 sm:pt-12">
        <Breadcrumbs items={[{ label: "Datasets", to: "/datasets" }, { label: meta.title }]} className="mb-4" />
        <SchemaEyebrow className="mb-2">Dataset</SchemaEyebrow>
        <h1 className="font-display text-h1 text-ink">{meta.title}</h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-ink-muted">{meta.description}</p>
        <p className="mt-4 font-mono text-sm tabular-nums text-ink-muted" data-testid="dataset-figures">
          {plural(meta.tables.length, "table")} <span aria-hidden>·</span> {plural(rows, "row")} <span aria-hidden>·</span> {plural(meta.outcomes, "documented outcome")}
        </p>
      </header>

      <section aria-labelledby="ds-context" className="rule-heavy grid grid-cols-1 gap-8 pt-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          <h2 id="ds-context" className="font-display text-xl font-bold text-ink">The situation</h2>
          <p className="mt-2 max-w-prose leading-relaxed text-ink">{meta.context}</p>
          <h3 className="mt-6 font-display text-base font-bold text-ink">What you will practise</h3>
          <ol className="mt-2 max-w-prose list-decimal space-y-1 pl-5 leading-relaxed text-ink">
            {meta.objectives.map((o) => <li key={o}>{o}</li>)}
          </ol>
          <RowCount className="mt-2" count={meta.objectives.length} noun="objective" />
        </div>
        <div>
          <h3 className="font-display text-base font-bold text-ink">Tables</h3>
          <ul className="mt-2" aria-label={`Tables in ${meta.title}`}>
            {meta.tables.map((t) => (
              <li key={t.name} className="rule-row flex items-baseline justify-between gap-4 py-1.5">
                <a href={`#${tableAnchor(t.name)}`} className="font-mono text-sm text-ink underline decoration-[color:var(--color-border-strong)] underline-offset-4 hover:decoration-current">{t.name}</a>
                <span className="font-mono text-xs tabular-nums text-ink-muted">{plural(t.rows, "row")}</span>
              </li>
            ))}
          </ul>
          <RowCount className="mt-1" count={meta.tables.length} noun="table" />
          <h3 className="mt-6 font-display text-base font-bold text-ink">Licence and provenance</h3>
          <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
            <dt className="font-mono text-ink-faint">licence</dt>
            <dd className="text-ink">{meta.licence === "original" ? "Original" : "Licensed"}: {meta.licenceText}{meta.licenceSource ? <> (<span className="break-all">{meta.licenceSource}</span>)</> : null}</dd>
            <dt className="font-mono text-ink-faint">generator</dt>
            <dd className="break-all font-mono text-ink-muted">{meta.provenance.generator}</dd>
            <dt className="font-mono text-ink-faint">seed</dt>
            <dd className="font-mono tabular-nums text-ink-muted">{meta.provenance.seed}</dd>
          </dl>
        </div>
      </section>
    </>
  );
}

/** Unknown slug: the failed query, the empty result and the way back. */
export function DatasetNotFound({ slug }: { slug: string }) {
  return (
    <div className="max-w-2xl py-16" data-testid="dataset-not-found">
      <p className="font-mono text-sm text-ink-muted">{`ERROR: dataset "${slug}" does not exist`}</p>
      <h1 className="mt-3 font-display text-h1 text-ink">Dataset not found</h1>
      <p className="mt-3 text-ink-muted">There is no dataset at this address. The list of datasets has every one that exists.</p>
      <div className="rule-heavy mt-8 pt-4">
        <RowCount count={0} />
        <Link to="/datasets" className="mt-5 inline-block font-medium text-ink underline underline-offset-4">All datasets</Link>
      </div>
    </div>
  );
}
