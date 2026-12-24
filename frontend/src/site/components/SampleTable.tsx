// PostgreSQL DATE values reach the browser as midnight-UTC instants; show them as the date the learner typed.
const MIDNIGHT_ISO = /^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.000)?Z$/;
export const cell = (v: unknown): string => {
  if (v === null || v === undefined) return "NULL";
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? String(v) : v.toISOString().replace(MIDNIGHT_ISO, "$1");
  if (typeof v === "string") return v.replace(MIDNIGHT_ISO, "$1");
  return typeof v === "object" ? JSON.stringify(v) : String(v);
};

/** Compact read-only result table for derived/sample rows. */
export function SampleTable({ columns, rows, caption, max = 20 }: { columns: string[]; rows: unknown[][]; caption?: string; max?: number }) {
  if (!columns.length) return null;
  return (
    <div tabIndex={0} data-help="sample-table" className="overflow-x-auto rounded border border-surface-border">
      <table className="min-w-full text-xs">
        {caption && <caption className="px-2 py-1 text-left text-ink-faint">{caption}</caption>}
        <thead className="bg-surface-soft">
          <tr>{columns.map((c, i) => <th key={i} className="whitespace-nowrap px-2 py-1 text-left font-semibold text-ink-muted">{c}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-surface-border">
          {rows.slice(0, max).map((r, i) => (
            <tr key={i}>{r.map((v, j) => <td key={j} className={`whitespace-nowrap px-2 py-1 font-mono ${v === null ? "italic text-ink-faint" : "text-ink"}`}>{cell(v)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
