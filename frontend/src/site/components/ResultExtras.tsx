/**
 * Two learner lines for the results panel, loaded lazily (they stay out of the entry bundle):
 *  - ClauseLine: "Where it first went wrong: …" under a wrong submit (lib/clauseDiff.ts). Display only.
 *  - ErrorFixLine: the one-line worked fix under an SQL error, with "Fix it" when the fix is mechanical (lib/errorFix.ts).
 *    "Fix it" only changes the editor text; it never runs or submits.
 */
import { useMemo } from "react";
import type { SubmitResult } from "../../types";
import { whereItWentWrong } from "../lib/clauseDiff";
import { errorFix } from "../lib/errorFix";
import type { ErrorContext } from "../lib/errorHelp";

export function ClauseLine({ sql, submitResult }: { sql?: string; submitResult: SubmitResult }) {
  const blame = useMemo(() => whereItWentWrong(sql, submitResult), [sql, submitResult]);
  if (!blame) return null;
  return (
    <p className="mt-2 text-ink" data-testid="verdict-clause" data-clause={blame.clause}>
      <strong>Where it first went wrong:</strong> {blame.text}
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
