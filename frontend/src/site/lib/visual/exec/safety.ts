/**
 * Safety policy of the visualizer (decisions S3, S4; fixes C-02 and C-03).
 *
 * - Learning Mode runs derived stage queries only for a statement the parser-based policy (workspace/adapters/sql/policy.ts,
 *   docs/WORKSPACE_SQL_SAFETY.md) verifies as ONE read-only query. DML, DDL and data-changing CTEs
 *   (`WITH x AS (DELETE … RETURNING …) SELECT …`) are refused before anything is sent, with an honest message.
 * - EXPLAIN ANALYZE runs the statement, so it gets the same gate, plus a READ ONLY transaction that is rolled back (plan.ts).
 * - Plain EXPLAIN never executes the statement; Plan Mode may show it for DML too (still inside a READ ONLY transaction).
 *
 * B's analyzer verdict (`StatementInfo.readOnly`) is a second opinion when the caller has it: either one saying "not read-only"
 * refuses. Neither can make the other more permissive.
 */
import type { ReadOnlyVerdict } from "../../sqlviz/types";

export type VizSafety =
  | { ok: true }
  | { ok: false; code: "empty" | "multi-statement" | "not-read-only"; message: string; reasons: string[] };

const NOT_RUN = "Nothing was run.";

/** Can the visualizer execute derived stages (and EXPLAIN ANALYZE) for `sql`? */
export async function checkVizSql(sql: string, verdict?: ReadOnlyVerdict | null): Promise<VizSafety> {
  if (!sql.trim()) return { ok: false, code: "empty", message: "Write a query first.", reasons: [] };
  const { checkSqlPolicy } = await import("../../../workspace/adapters/sql/policy");
  const v = await checkSqlPolicy(sql, "read-only");
  if (v.statements > 1) {
    return { ok: false, code: "multi-statement", message: `The visualizer shows one query at a time; this text has ${v.statements} statements. ${NOT_RUN}`, reasons: v.reasons };
  }
  // B's verdict refuses for safety reasons only; a volatile function is an exactness matter (exactness.ts), not a safety one.
  const bRefusals = (verdict?.reasons ?? []).filter((r) => r.code !== "volatile-function" && r.code !== "parse-error");
  if (!v.allowed || bRefusals.length) {
    const why = [...v.reasons, ...bRefusals.map((r) => r.detail)].filter(Boolean);
    const message = `The visualizer only runs read-only queries, and this one is not: ${why[0] ?? "it could not be verified as read-only."} ${NOT_RUN} Run and Submit still run it, in a transaction that is always rolled back.`.replace(/\s+/g, " ").trim();
    return { ok: false, code: "not-read-only", message, reasons: why };
  }
  return { ok: true };
}
