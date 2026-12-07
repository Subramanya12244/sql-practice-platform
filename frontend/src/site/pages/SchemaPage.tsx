import { Suspense, lazy, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { usePage } from "../SiteApp";
import { Container, PageHeader, Skeleton, Tabs } from "../components/ui";
import { Seo, breadcrumbs } from "../lib/seo";
import { erDiagramSource } from "../lib/data";
import { HelpTooltip } from "../help/HelpTooltip";

// Mermaid is ~1 MB, so the diagram renders only in the browser, on demand.
const SchemaFlow = lazy(() => import("../components/SchemaFlow"));
const ErDiagram = lazy(() => import("../../components/ErDiagram").then((m) => ({ default: m.ErDiagram })));

export function SchemaPage() {
  const { data } = usePage();
  const schema = data.schema ?? [];
  const [mounted, setMounted] = useState(false);
  const [view, setView] = useState<"interactive" | "static">("interactive");
  useEffect(() => setMounted(true), []);
  const relationships = schema.flatMap((t) =>
    t.columns.filter((c) => c.fk).map((c) => ({ from: t.name, column: c.name, to: c.fk!.table, toColumn: c.fk!.column })),
  );

  return (
    <Container>
      <Seo
        title="Northwind Database Schema & ER Diagram (PostgreSQL)"
        description={`The Northwind sample database explained: all ${schema.length} tables, columns, data types, primary keys and foreign keys, with an entity-relationship diagram for SQL practice.`}
        path="/schema"
        jsonLd={[breadcrumbs([{ name: "Home", path: "/" }, { name: "Schema", path: "/schema" }])]}
      />
      <PageHeader
        eyebrow="Reference"
        title="Northwind database schema"
        intro={`Every practice question runs on these ${schema.length} tables. Orders link customers, employees and shippers; order_details links orders to products, which belong to categories and suppliers.`}
      />
      <p className="-mt-4 mb-6 text-sm text-ink-muted">
        Prefer a guided walk-through? <Link to="/visual-notes/dataset/northwind" className="font-medium text-ink underline underline-offset-4 hover:text-ink-muted">Visual notes for Northwind</Link>: tables, keys, join paths and example queries, drawn step by step.
      </p>

      <section aria-labelledby="er" data-help="schema-er">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 id="er" className="font-display text-lg font-bold text-ink">Entity-relationship diagram <HelpTooltip id="schema-explorer" label="What is the schema explorer?" /></h2>
          <Tabs label="Diagram view" value={view} onChange={setView} tabs={[{ id: "interactive", label: "Interactive" }, { id: "static", label: "Static" }]} />
        </div>
        {!mounted ? <Skeleton className="h-[560px]" /> : view === "interactive" ? (
          <Suspense fallback={<Skeleton className="h-[560px]" />}><SchemaFlow schema={schema} /></Suspense>
        ) : (
          <div className="rounded-card border border-surface-border bg-surface-raised p-4">
            <Suspense fallback={<Skeleton className="h-[480px]" />}><ErDiagram source={erDiagramSource(schema)} /></Suspense>
          </div>
        )}
      </section>

      <h2 className="mt-12 font-display text-xl font-bold text-ink">Relationships</h2>
      <ul className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
        {relationships.map((r) => (
          <li key={`${r.from}.${r.column}`} className="font-mono text-ink-muted">
            <span className="text-ink">{r.from}.{r.column}</span> → {r.to}.{r.toColumn}
          </li>
        ))}
      </ul>

      <h2 data-help="schema-tables" className="mt-12 font-display text-xl font-bold text-ink">Tables</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {schema.map((t) => (
          <section key={t.name} id={t.name} className="overflow-hidden rounded-card border border-surface-border bg-surface-raised">
            <h3 className="border-b border-surface-border px-4 py-2.5 font-mono font-semibold text-ink">{t.name}</h3>
            <table className="w-full text-sm">
              <thead className="sr-only">
                <tr><th>Column</th><th>Type</th><th>Key</th></tr>
              </thead>
              <tbody>
                {t.columns.map((c) => (
                  <tr key={c.name} className="border-b border-surface-border last:border-0">
                    <td className="px-4 py-1.5 font-mono text-ink">{c.name}</td>
                    <td className="px-2 py-1.5 font-mono text-xs text-ink-faint">{c.type}{c.notNull ? " not null" : ""}</td>
                    <td className="px-4 py-1.5 text-right text-xs">
                      {c.pk && <span className="font-semibold text-warn">PK</span>}
                      {c.fk && (
                        <a href={`#${c.fk.table}`} className="ml-2 text-ink hover:underline">FK → {c.fk.table}</a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
      <p className="mt-8 text-sm text-ink-muted">
        Ready to query it? <Link to="/questions" className="font-medium text-ink hover:underline">Pick a practice question</Link>.
      </p>
    </Container>
  );
}
