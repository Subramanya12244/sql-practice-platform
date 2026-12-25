/**
 * Two learner lines for the results panel, loaded lazily (they stay out of the entry bundle):
 *  - ClauseLine: the qualified diagnosis under a wrong submit ("Most likely issue, check this clause: …", "Confirmed syntax error",
 *    "Result mismatch" …; lib/clauseDiff.ts diagnoseSubmit). Display only.
 *  - ErrorFixLine: the one-line worked fix under an SQL error, with "Fix it" when the fix is mechanical (lib/errorFix.ts).
 *    "Fix it" only changes the editor text; it never runs or submits.
 */
import { useMemo } from "react";
import type { SubmitResult } from "../../types";
import { diagnoseSubmit } from "../lib/clauseDiff";
import { errorFix } from "../lib/errorFix";
import type { ErrorContext } from "../lib/errorHelp";

export function ClauseLine({ sql, submitResult }: { sql?: string; submitResult: SubmitResult }) {
  const d = useMemo(() => diagnoseSubmit(sql, submitResult), [sql, submitResult]);
  if (!d) return null;
  return (
    <p className="mt-2 text-ink" data-testid="verdict-clause" data-status={d.status} data-clause={d.clause}>
      <strong>{d.label}:</strong> {d.text}
    </p>
  );
}

export function ErrorFixLine({
  message,
  sql,
  catalog,
  position,
  onApply,
}: {
  message?: string | null;
  sql?: string;
  catalog?: ErrorContext["catalog"];
  position?: number | null;
  /** Absent when the fix cannot be applied (the result is stale, or came from a selection): the text still shows. */
  onApply?: (sql: string) => void;
}) {
  const fix = useMemo(() => errorFix(message, sql, { catalog }, position), [message, sql, catalog, position]);
  if (!fix) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink" data-testid="sql-error-fix" data-code={fix.code}>
      <span>{fix.text}</span>
      {fix.sql && onApply && (
        <button type="button" className="btn-secondary" onClick={() => onApply(fix.sql!)} title="Put this fix in the editor. Nothing runs until you run it.">
          Fix it
        </button>
      )}
    </div>
  );
}
