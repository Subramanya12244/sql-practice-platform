import { lazy, Suspense } from "react";
import type { DatasetTable } from "../../../lib/lab/contract";
import { SQL_TYPE } from "../../../lib/lab/contract";
import type { SchemaTable } from "../../../types";
import { erDiagramSource } from "../../../lib/data";
import { ChamferBox, RowCount } from "../../ledger";
import { Skeleton } from "../../ui";

// The existing theme-aware ER diagram (mermaid, loaded on demand). Same component as /schema and the project pages.
const ErDiagram = lazy(() => import("../../../../components/ErDiagram").then((m) => ({ default: m.ErDiagram })));

/** A dataset's tables in the shape erDiagramSource (lib/data.ts) already draws. */
export function schemaTables(tables: DatasetTable[]): SchemaTable[] {
  return tables.map((t) => ({
    name: t.name,
    columns: t.columns.map((c) => ({ name: c.name, type: SQL_TYPE[c.type], pk: !!c.pk, notNull: !c.nullable, fk: c.ref ? { ...c.ref } : null })),
  }));
}

export function relationships(tables: DatasetTable[]): { from: string; to: string }[] {
  return tables.flatMap((t) => t.columns.filter((c) => c.ref).map((c) => ({ from: `${t.name}.${c.name}`, to: `${c.ref!.table}.${c.ref!.column}` })));
}

/** The ER diagram plus the same relationships as text, so the schema never depends on the picture alone. */
export function DatasetSchema({ tables, title }: { tables: DatasetTable[]; title: string }) {
  const rels = relationships(tables);
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
      <ChamferBox as="figure" className="min-w-0 p-4">
        <Suspense fallback={<Skeleton className="h-[360px]" />}>
          <ErDiagram source={erDiagramSource(schemaTables(tables))} />
        </Suspense>
        <figcaption className="mt-3 text-xs text-ink-muted">Entity relationship diagram of {title}: every table with its columns, primary keys (PK) and foreign keys (FK).</figcaption>
      </ChamferBox>
      <div>
        <h3 className="font-display text-base font-bold text-ink">Relationships</h3>
        <ul className="mt-2 font-mono text-xs" aria-label="Foreign keys">
          {rels.map((r) => (
            <li key={r.from} className="rule-row break-all py-1.5 text-ink-muted">
              <span className="text-ink">{r.from}</span> <span aria-hidden>{"->"}</span><span className="sr-only">references</span> {r.to}
            </li>
          ))}
        </ul>
        <RowCount className="mt-1" count={rels.length} noun="foreign key" />
      </div>
    </div>
  );
}
