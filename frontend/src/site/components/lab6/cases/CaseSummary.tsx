import type { CaseStudyDoc } from "../../../lib/lab/contract";
import { fillFinding } from "../../../lib/lab/content";
import { RowCount } from "../../ledger";

/**
 * The case summary, built only from the learner's own passing results (fillFinding over the rows their query returned when the
 * check passed). A task without a passing result in this visit shows an open line, never the reference's numbers.
 */
export function CaseSummary({ doc, passing }: { doc: CaseStudyDoc; passing: Record<string, unknown[][]> }) {
  const withFinding = doc.tasks.filter((t) => t.finding);
  const filled = withFinding.filter((t) => passing[t.id]).length;
  return (
    <div data-testid="case-summary">
      <ul>
        {withFinding.map((t) => {
          const rows = passing[t.id];
          return (
            <li key={t.id} className="rule-row py-2 text-sm" data-testid={`case-finding-${t.id}`} data-filled={rows ? "true" : "false"}>
              <p className="font-mono text-xs text-ink-faint">{t.title}</p>
              {rows ? <p className="mt-0.5 leading-relaxed text-ink">{fillFinding(t.finding!, rows)}</p> : <p className="mt-0.5 text-ink-muted">Open: pass this task to fill in this line from your result.</p>}
            </li>
          );
        })}
      </ul>
      <RowCount className="mt-1" count={filled} noun="finding" />
      {withFinding.length > filled && <p className="text-xs text-ink-muted">{withFinding.length - filled} of {withFinding.length} still open.</p>}
    </div>
  );
}
