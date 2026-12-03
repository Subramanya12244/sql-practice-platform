import { rowCountLabel } from "./ledgerLogic";

/**
 * The psql footer: "(23 rows)", "(1 row)", "(0 rows)". End every list, table and result set with it; an empty state is the same
 * component with 0 (put the sentence that explains why above it). `noun` renames the row ("task" gives "(3 tasks)").
 */
export function RowCount({ count, noun = "row", className = "" }: { count: number; noun?: string; className?: string }) {
  return (
    <p data-testid="row-count" className={`row-count ${className}`}>
      {rowCountLabel(count, noun)}
    </p>
  );
}
