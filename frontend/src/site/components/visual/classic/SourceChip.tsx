/**
 * Where a displayed fact comes from (executed, derived, illustrative, plan, parsed, authored). Every stage and item carries one (S17).
 * Text, not colour, carries the meaning; the tooltip says exactly what the label promises.
 */
import { SOURCE_TEXT, type SourceLabel } from "../../../lib/visual/classic/viewModel";

export function SourceChip({ source, note, className = "" }: { source: SourceLabel; note?: string; className?: string }) {
  const t = SOURCE_TEXT[source];
  return (
    <span data-source={source} title={note ? `${t.title} ${note}` : t.title} className={`cx-src font-mono ${className}`}>
      {t.label}
    </span>
  );
}
