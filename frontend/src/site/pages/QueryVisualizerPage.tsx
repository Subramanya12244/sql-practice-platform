import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { AlignLeft, Link2, Play } from "lucide-react";
import { Container, PageHeader, Skeleton } from "../components/ui";
import { SqlVisualizer } from "../components/SqlVisualizer";
import { SHARE_DATASETS, buildShareUrl, looksReadOnly, parseShareParams, type ShareDataset } from "../lib/vizShareLink";
import { VisualHelp } from "../components/visual/VisualHelp";
import { QueryCompare } from "../components/visual/QueryCompare";
import { Seo, breadcrumbs } from "../lib/seo";
import { receive } from "../lib/handoff";

const CodeEditor = lazy(() => import("../components/CodeEditor"));

const PRESETS: { label: string; sql: string }[] = [
  {
    label: "JOIN + GROUP BY + HAVING",
    sql: "SELECT c.country, COUNT(*) AS orders\nFROM customers c\nJOIN orders o ON o.customer_id = c.customer_id\nWHERE o.freight > 10\nGROUP BY c.country\nHAVING COUNT(*) >= 3\nORDER BY orders DESC, c.country\nLIMIT 5;",
  },
  {
    label: "LEFT JOIN (unmatched rows)",
    sql: "SELECT c.customer_id, c.company_name, o.order_id\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.order_id IS NULL;",
  },
  {
    label: "Window function ranking",
    sql: "SELECT category_id, product_name, unit_price,\n       RANK() OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS price_rank\nFROM products\nORDER BY category_id, price_rank;",
  },
  { label: "DISTINCT", sql: "SELECT DISTINCT country\nFROM customers\nORDER BY country;" },
  { label: "CTE", sql: "WITH big AS (\n  SELECT customer_id, COUNT(*) AS n FROM orders GROUP BY customer_id\n)\nSELECT c.company_name, big.n\nFROM customers c JOIN big ON big.customer_id = c.customer_id\nWHERE big.n > 10\nORDER BY big.n DESC;" },
  { label: "UNION (set operator)", sql: "SELECT country FROM customers\nUNION\nSELECT country FROM suppliers\nORDER BY country;" },
  { label: "INTERSECT", sql: "SELECT country FROM customers\nINTERSECT\nSELECT country FROM suppliers\nORDER BY country;" },
  { label: "EXCEPT", sql: "SELECT country FROM customers\nEXCEPT\nSELECT country FROM suppliers\nORDER BY country;" },
  { label: "UNION ALL with LIMIT", sql: "SELECT country FROM customers\nUNION ALL\nSELECT country FROM suppliers\nORDER BY country\nLIMIT 10;" },
  { label: "Nested set operations", sql: "(SELECT country FROM customers UNION SELECT country FROM suppliers)\nEXCEPT\nSELECT 'USA';" },
  { label: "CASE and NULL", sql: "SELECT customer_id,\n       CASE WHEN region IS NULL THEN 'no region' ELSE region END AS region_label\nFROM customers\nORDER BY customer_id;" },
  { label: "Subquery", sql: "SELECT product_name, unit_price\nFROM products\nWHERE unit_price > (SELECT AVG(unit_price) FROM products)\nORDER BY unit_price DESC;" },
];

/** The six datasets every browser has (the playground's built-ins). Presets are written for Northwind. */
const DATASET_TITLE: Record<ShareDataset, string> = {
  northwind: "Northwind",
  hr: "HR & Employees",
  sales: "Sales Pipeline",
  ecommerce: "E-commerce Store",
  banking: "Retail Banking",
  inventory: "Warehouse Inventory",
};

/** What is on screen: the query, its dataset and the step to open on (a share link's), keyed so a new run remounts the visualizer. */
interface Run { sql: string; db: ShareDataset; step?: number; n: number }

export function QueryVisualizerPage() {
  const { search } = useLocation();
  const [sql, setSql] = useState(PRESETS[0].sql);
  const [db, setDb] = useState<ShareDataset>("northwind");
  const [mounted, setMounted] = useState(false);
  const [ran, setRan] = useState<Run | null>(null);
  const [step, setStep] = useState(0);
  const [fmtError, setFmtError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<{ ok: boolean; text: string; url?: string } | null>(null);
  const [heldBack, setHeldBack] = useState(false);

  const visualize = (text: string, dataset: ShareDataset, at?: number) => {
    setStep(at ?? 0);
    setShareNote(null);
    setHeldBack(false);
    setRan((r) => ({ sql: text, db: dataset, step: at, n: (r?.n ?? 0) + 1 }));
  };

  // Tidy the query in the editor. The formatter loads on first use, and a query it cannot parse is left exactly as typed.
  const format = async () => {
    try {
      const { formatStandardSql } = await import("../../utils/formatSql");
      setSql(formatStandardSql(sql));
      setFmtError(null);
    } catch (e) {
      setFmtError(e instanceof Error ? e.message.split("\n")[0] : "The query could not be formatted.");
    }
  };

  useEffect(() => {
    setMounted(true);
    // A hand-off from another tool, unless a share link is open (the link wins).
    if (parseShareParams(search)) return;
    const h = receive("visualizer");
    if (h?.a) {
      setSql(h.a);
      visualize(h.a, "northwind");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A share link (?sql=&db=&step=), read after hydration (the prerendered page has no query string) and again whenever the query string
  // changes on client-side navigation. Applied once per distinct search, so the learner's edits stay until the link itself changes.
  const appliedSearch = useRef<string | null>(null);
  useEffect(() => {
    if (appliedSearch.current === search) return;
    appliedSearch.current = search;
    const shared = parseShareParams(search);
    if (!shared) return;
    setSql(shared.sql);
    setDb(shared.dataset);
    // A statement that might change data is put in the editor but never visualized by itself (the engine refuses it anyway).
    if (looksReadOnly(shared.sql)) visualize(shared.sql, shared.dataset, shared.step);
    else { setRan(null); setHeldBack(true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const onStep = useCallback((i: number) => setStep(i), []);

  const copyLink = async () => {
    if (!ran) return;
    const built = buildShareUrl({ sql: ran.sql, dataset: ran.db, step }, window.location.origin);
    if (!built.ok || !built.url) {
      setShareNote({ ok: false, text: built.ok ? "This query cannot be shared." : built.error });
      return;
    }
    try {
      await navigator.clipboard.writeText(built.url);
      setShareNote({ ok: true, text: `Link copied: it opens this query on ${DATASET_TITLE[ran.db]} at step ${step + 1}.`, url: built.url });
    } catch {
      setShareNote({ ok: true, text: "Copy this link:", url: built.url });
    }
  };

  return (
    <Container wide>
      <Seo
        title="SQL Visualizer — See How a Query Runs Step by Step"
        description="Step through FROM, JOIN, WHERE, GROUP BY, HAVING, window functions, SELECT, ORDER BY and LIMIT with real intermediate rows, CTE and subquery steps, and PostgreSQL's plan."
        path="/query-visualizer"
        jsonLd={[breadcrumbs([{ name: "Home", path: "/" }, { name: "SQL Visualizer", path: "/query-visualizer" }])]}
      />
      <PageHeader
        eyebrow="Practice"
        title="SQL Visualizer"
        intro="Two views of one query. How SQL defines it: the logical steps with real intermediate rows, CTEs and subqueries included. How PostgreSQL ran it: the actual plan. Every block says where its information comes from, and every practice question has the same visualizer built in."
      />
      <VisualHelp id="sql" className="mb-3" />
      <div className="mb-3 flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" onClick={() => { setSql(p.sql); setDb("northwind"); }} className="rounded border border-surface-border px-3 py-1.5 text-sm text-ink-muted hover:text-ink">{p.label}</button>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <div className="min-w-0 space-y-3">
          <label className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
            Dataset
            <select data-testid="viz-dataset" value={db} onChange={(e) => setDb(e.target.value as ShareDataset)} className="rounded border border-surface-border bg-surface px-2 py-1 text-sm text-ink">
              {SHARE_DATASETS.map((id) => <option key={id} value={id}>{DATASET_TITLE[id]}</option>)}
            </select>
          </label>
          {mounted ? (
            <Suspense fallback={<Skeleton className="h-[260px]" />}>
              <CodeEditor value={sql} onChange={(v) => { setSql(v); setFmtError(null); }} onRun={() => visualize(sql, db)} height={260} label="Query to visualize" />
            </Suspense>
          ) : <Skeleton className="h-[260px]" />}
          <button type="button" data-help="viz-go" onClick={() => visualize(sql, db)} className="inline-flex items-center gap-2 rounded chamfer chamfer-sm bg-ink px-4 py-2 text-sm font-semibold text-surface">
            <Play className="h-4 w-4" aria-hidden /> Visualize
          </button>
          <button type="button" onClick={() => void format()} className="ml-2 inline-flex shrink-0 items-center justify-center gap-2 rounded border border-surface-border px-3 py-2 text-sm font-medium text-ink-muted hover:border-ink/45 hover:text-ink">
            <AlignLeft className="h-4 w-4" aria-hidden /> Format SQL
          </button>
          {fmtError && <p role="alert" className="text-xs text-danger" data-testid="format-error">Could not format: {fmtError}</p>}
          {heldBack && <p role="status" data-testid="share-held" className="rounded border border-warn/30 bg-warn-dim px-3 py-2 text-xs text-ink">This shared statement may change data, so it was not visualized automatically. Read it first; the visualizer never runs data-changing statements.</p>}
          <p className="text-xs text-ink-faint">Runs in your browser on {DATASET_TITLE[db]}; every query is rolled back. Steps show sample rows; counts are exact.</p>
        </div>
        <div className="min-w-0 rounded-card border border-surface-border bg-surface-raised p-4">
          {ran ? (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <button type="button" data-testid="viz-copy-link" onClick={() => void copyLink()} className="inline-flex items-center gap-2 rounded border border-surface-border px-3 py-1.5 text-xs font-medium text-ink-muted hover:text-ink">
                  <Link2 className="h-3.5 w-3.5" aria-hidden /> Copy link
                </button>
                {shareNote && (
                  <span role="status" data-testid="viz-share-note" className={`min-w-0 text-xs ${shareNote.ok ? "text-ink-muted" : "text-danger"}`}>
                    {shareNote.text}
                    {shareNote.url && <input readOnly aria-label="Share link" value={shareNote.url} onFocus={(e) => e.currentTarget.select()} className="ml-2 w-56 max-w-full rounded border border-surface-border bg-surface px-1 py-0.5 font-mono text-[11px] text-ink" />}
                  </span>
                )}
              </div>
              <SqlVisualizer key={ran.n} sql={ran.sql} dataset={ran.db} defaultView="logical" initialStep={ran.step} onStep={onStep} />
            </>
          ) : <p className="text-sm text-ink-muted">Pick an example or write a query, then press Visualize.</p>}
        </div>
      </div>
      {mounted && <div className="mt-6"><QueryCompare initialA={PRESETS[0].sql} initialB={PRESETS[0].sql} /></div>}
    </Container>
  );
}
