/**
 * Value rendering shared by InlineResults and the Tests panel's diff samples: NULL is a muted italic `NULL` chip (never the text
 * "null" or an empty cell), long values are cut with the full text in `title` (also readable by screen readers through the cell).
 */
import { cellText } from "../../../lib/testExplorer/tableExport";

export const CELL_MAX = 80;
const TITLE_MAX = 2_000;

export function NullChip() {
  return <span className="inline-block rounded-sm bg-surface-soft px-1 text-[10px] font-medium italic leading-4 text-ink-faint">NULL</span>;
}

/** One cell: the NULL chip, or the text cut at CELL_MAX characters (title holds up to 2,000). */
export function ValueCell({ v }: { v: unknown }) {
  if (v === null || v === undefined) return <NullChip />;
  const s = cellText(v);
  if (s.length <= CELL_MAX) return <>{s}</>;
  return <span title={s.length > TITLE_MAX ? `${s.slice(0, TITLE_MAX)}…` : s}>{`${s.slice(0, CELL_MAX - 1)}…`}</span>;
}
