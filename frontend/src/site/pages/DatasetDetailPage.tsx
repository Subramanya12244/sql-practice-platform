import { useEffect, useState, type ReactNode } from "react";
import type { DatasetDoc } from "../lib/lab/contract";
import { usePage } from "../SiteApp";
import { Container } from "../components/ui";
import { SchemaEyebrow } from "../components/ledger";
import { Seo, breadcrumbs, canonical } from "../lib/seo";
import { DatasetHead, DatasetNotFound } from "../components/lab6/datasets/DatasetHead";
import { DatasetSchema } from "../components/lab6/datasets/DatasetSchema";
import { DatasetTableSection, PREVIEW_ROWS } from "../components/lab6/datasets/DatasetTableSection";
import { DatasetOutcomes } from "../components/lab6/datasets/DatasetOutcomes";
import { datasetMeta, datasetPath, type DatasetMeta, type WithDatasets } from "../components/lab6/datasets/meta";
import { DatasetUsedIn } from "../components/lab/DatasetUsedIn";

type Load = { slug: string; doc: DatasetDoc | null; missing: boolean; error: string | null };

/**
 * /datasets/:slug (a lazy chunk; see components/lab6/datasets/DatasetRoutes.tsx). The head (title, context, objectives, licence,
 * tables and row counts) is metadata from page data and is prerendered. The dataset itself loads after mount: the schema diagram,
 * a data dictionary, real preview rows and a CSV download per table, and the documented outcomes.
 */
export function DatasetDetailPage() {
  const { data, params } = usePage();
  const slug = params.slug ?? "";
  const fromPage = (data as WithDatasets).labDataset;
  const [load, setLoad] = useState<Load>({ slug, doc: null, missing: false, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setLoad({ slug, doc: null, missing: false, error: null });
    import("../lib/lab/datasets/loader")
      .then(async ({ datasetSlugs, loadDataset }) => {
        if (!datasetSlugs().includes(slug)) return live && setLoad({ slug, doc: null, missing: true, error: null });
        const doc = await loadDataset(slug);
        if (live) setLoad({ slug, doc, missing: false, error: null });
      })
      .catch((e: unknown) => live && setLoad({ slug, doc: null, missing: false, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      live = false;
    };
  }, [slug, attempt]);

  const current = load.slug === slug ? load : { slug, doc: null, missing: false, error: null };
  const meta: DatasetMeta | null = fromPage?.id === slug ? fromPage : current.doc ? datasetMeta(current.doc) : null;
  const path = datasetPath(slug);

  if (current.missing && !meta) {
    return (
      <Container>
        <Seo title="Dataset not found" description="This dataset does not exist." path={path} noindex />
        <DatasetNotFound slug={slug} />
      </Container>
    );
  }

  return (
    <Container className="pb-16">
      <Seo
        title={meta ? `${meta.title} dataset` : "Dataset"}
        description={meta ? meta.description : "A practice dataset with its data dictionary, schema, sample rows and CSV downloads."}
        path={path}
        jsonLd={meta ? [
          breadcrumbs([{ name: "Datasets", path: "/datasets" }, { name: meta.title, path }]),
          { "@context": "https://schema.org", "@type": "Dataset", name: meta.title, description: meta.description, url: canonical(path), isAccessibleForFree: true },
        ] : []}
      />
      {meta ? <DatasetHead meta={meta} /> : <h1 className="pt-12 font-display text-h1 text-ink">Dataset</h1>}
      {meta ? <p className="mt-4 text-sm text-ink-muted" data-testid="dataset-visual-notes">Study it visually: <a href={`/visual-notes/dataset/lab-${slug}`} className="text-ink underline underline-offset-2 hover:text-accent">Visual Notes for this dataset</a> (tables, keys, every outcome query drawn step by step, downloadable as a PDF).</p> : null}
      {meta && <DatasetUsedIn slug={slug} />}
      {current.doc ? <DatasetBody doc={current.doc} /> : <BodyWait error={current.error} onRetry={() => setAttempt((n) => n + 1)} />}
    </Container>
  );
}

/** Holds the space the body will take (so the footer does not jump) and says what is happening, or what failed. */
function BodyWait({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return (
    <div className="mt-14 min-h-screen" aria-busy={error ? undefined : true} data-testid="dataset-body-wait">
      {error ? (
        <div role="alert" className="rule-heavy pt-4">
          <p className="font-mono text-sm text-danger">ERROR: the dataset could not be loaded</p>
          <p className="mt-1 text-sm text-ink-muted">{error}</p>
          <button type="button" onClick={onRetry} className="mt-3 text-sm font-medium text-ink underline underline-offset-4">Try again</button>
        </div>
      ) : (
        <p className="rule-heavy pt-4 text-sm text-ink-muted">Loading the data dictionary, schema diagram and sample rows...</p>
      )}
    </div>
  );
}

function DatasetBody({ doc }: { doc: DatasetDoc }) {
  return (
    <div data-testid="dataset-body">
      <Section id="ds-schema" eyebrow="Schema" title="How the tables connect">
        <DatasetSchema tables={doc.tables} title={doc.title} />
      </Section>

      <Section
        id="ds-tables"
        eyebrow="Tables"
        title="Data dictionary and sample rows"
        intro={`What every column means, then the first ${PREVIEW_ROWS} rows of real data. Download CSV gives the whole table, built in your browser from the same rows the PostgreSQL (PGlite) and Python copies are made from.`}
      >
        {doc.tables.map((t) => <DatasetTableSection key={t.name} doc={doc} table={t} />)}
      </Section>

      <Section
        id="ds-outcomes"
        eyebrow="Outcomes"
        title="Documented outcomes"
        intro="Questions this data answers, with the reference SQL and its answer. The dataset tests run each query on PostgreSQL (PGlite) and check that it returns exactly this answer."
      >
        <DatasetOutcomes outcomes={doc.outcomes} />
      </Section>
    </div>
  );
}

function Section({ id, eyebrow, title, intro, children }: { id: string; eyebrow: string; title: string; intro?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rule-heavy mt-14 pt-5">
      <SchemaEyebrow className="mb-1">{eyebrow}</SchemaEyebrow>
      <h2 id={id} className="font-display text-xl font-bold text-ink">{title}</h2>
      {intro && <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-muted">{intro}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}
