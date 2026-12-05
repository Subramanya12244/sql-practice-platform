import { useState } from "react";
import { Download } from "lucide-react";
import type { DatasetColumn, DatasetDoc, DatasetTable } from "../../../lib/lab/contract";
import { SQL_TYPE } from "../../../lib/lab/contract";
import { Button } from "../../ui";
import { RowCount } from "../../ledger";
import { LedgerTable, cellNode, isNumeric } from "./LedgerTable";
import { downloadCsv } from "./csvDownload";
import { tableAnchor } from "./DatasetHead";
import { count, plural } from "./meta";

/** Rows shown in a preview; the full table is in the CSV and in the SQL lab. */
export const PREVIEW_ROWS = 10;

function keyText(c: DatasetColumn): string {
  if (c.pk) return "primary key";
  if (c.ref) return `references ${c.ref.table}.${c.ref.column}`;
  return "";
}

/** One table: its data dictionary, the first rows of real data and a CSV download of the whole table. */
export function DatasetTableSection({ doc, table }: { doc: DatasetDoc; table: DatasetTable }) {
  const [offered, setOffered] = useState<string | null>(null);
  const preview = table.rows.slice(0, PREVIEW_ROWS);
  const headingId = `${tableAnchor(table.name)}-h`;

  return (
    <section id={tableAnchor(table.name)} aria-labelledby={headingId} className="rule-row scroll-mt-24 pt-6" data-testid="dataset-table">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h3 id={headingId} className="break-all font-mono text-lg font-semibold text-ink">{table.name}</h3>
          <p className="mt-1 max-w-prose text-sm leading-relaxed text-ink-muted">{table.description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-xs tabular-nums text-ink-muted">{plural(table.rows.length, "row")}, {plural(table.columns.length, "column")}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setOffered(downloadCsv(doc, table.name).name)}
            aria-label={`Download ${table.name} as CSV (${count(table.rows.length)} rows)`}
          >
            <Download className="h-4 w-4" aria-hidden /> Download CSV
          </Button>
        </div>
      </div>
      <p className="mt-1 min-h-[1.25rem] text-xs text-ink-muted" role="status">{offered ? `Downloaded ${offered}: ${count(table.rows.length)} rows, built in your browser.` : ""}</p>

      <div className="mt-3 grid grid-cols-1 gap-8">
        <div>
          <LedgerTable
            label={`Data dictionary: ${table.name}`}
            testId="data-dictionary"
            caption={<>Data dictionary: <span className="font-mono">{table.name}</span></>}
            columns={[
              { key: "column", label: "column" },
              { key: "type", label: "type" },
              { key: "nullable", label: "nullable" },
              { key: "key", label: "key" },
              { key: "description", label: "description", wrap: true },
            ]}
            rows={table.columns.map((c) => [
              <span key="n" className="font-mono text-ink">{c.name}</span>,
              <span key="t" className="font-mono text-ink-muted">{SQL_TYPE[c.type]}</span>,
              <span key="u" className="font-mono text-ink-muted">{c.nullable ? "yes" : "no"}</span>,
              <span key="k" className="font-mono text-xs text-ink-muted">{keyText(c) || <span className="sr-only">none</span>}</span>,
              c.description,
            ])}
          />
          <RowCount className="mt-2" count={table.columns.length} noun="column" />
        </div>
        <div>
          <LedgerTable
            label={`Preview: ${table.name}`}
            testId="preview-table"
            fit
            caption={<>First {count(preview.length)} of {count(table.rows.length)} rows in <span className="font-mono">{table.name}</span>, ordered by primary key</>}
            columns={table.columns.map((c) => ({ key: c.name, label: c.name, numeric: isNumeric(c.type) }))}
            rows={preview.map((r) => r.map((v, j) => cellNode(v, table.columns[j]?.type)))}
          />
          <RowCount className="mt-2" count={preview.length} />
        </div>
      </div>
    </section>
  );
}
