/**
 * PostgreSQL's physical plan, from EXPLAIN only (contract rule 4: never fabricated, estimated and actual always kept apart).
 *
 * - Plain `EXPLAIN (FORMAT JSON)` never executes the statement. It runs inside a READ ONLY transaction that is rolled back, so Plan
 *   Mode may show it for DML too (decision S3): PostgreSQL plans the DELETE without running it.
 * - `EXPLAIN (ANALYZE …)` executes the statement, so it is allowed only after safety.checkVizSql verifies one read-only query, and it
 *   runs with the read-only policy (parser check again in sqlRunner, then a READ ONLY transaction, then ROLLBACK) (decision S4).
 * - Timing (decision S6): by default ANALYZE runs with `TIMING OFF`, so only actual rows and loops are reported (deterministic).
 *   With `timing: true` per-node times and the execution time come back, labelled "one run in this browser".
 * - PostgreSQL 18 reports "Actual Rows" as the AVERAGE per loop (it can be fractional, e.g. 1.1 over 91 loops). It is kept as
 *   `rowsPerLoop` next to `loops`; no total is computed here.
 */
import { runRaw, type SqlDb } from "../../sqlRunner";
import type { ExplanationInput, ReadOnlyVerdict } from "../../sqlviz/types";
import { checkVizSql } from "./safety";

export interface PlanEstimate {
  startupCost: number | null;
  totalCost: number | null;
  rows: number | null;
  width: number | null;
}

export interface PlanActual {
  /** PostgreSQL 18: average rows per loop (may be fractional). */
  rowsPerLoop: number;
  loops: number;
  /** Per loop as well, as PostgreSQL reports it. */
  rowsRemovedByFilter?: number;
  rowsRemovedByJoinFilter?: number;
  /** Only with timing on: milliseconds, one run in this browser. */
  startupMs?: number;
  totalMs?: number;
}

export interface PlanNodeView {
  /** Path id ("0", "0.1", "0.1.0"), stable for one plan. */
  id: string;
  type: string;
  operation?: string;
  relation?: string;
  alias?: string;
  joinType?: string;
  strategy?: string;
  /** "CTE rev", "InitPlan 1", "SubPlan 2": what this node computes for its parent. */
  subplanName?: string;
  /** For CTE Scan: the CTE it reads. */
  cteName?: string;
  /** Outer, Inner, InitPlan, SubPlan, Member … */
  parentRelationship?: string;
  indexName?: string;
  /** Hash / Merge / Index / Join condition, in PostgreSQL's own text. */
  condition?: string;
  filter?: string;
  sortKey?: string[];
  groupKey?: string[];
  estimated: PlanEstimate;
  actual?: PlanActual;
  children: PlanNodeView[];
  /** The node exactly as PostgreSQL returned it (for any field this view does not name). */
  raw: Record<string, unknown>;
}

export type PlanResult =
  | {
      ok: true;
      source: "plan";
      /** true: EXPLAIN ANALYZE ran the statement (read-only verified). false: estimates only, nothing executed. */
      analyzed: boolean;
      timing: boolean;
      root: PlanNodeView;
      /** Only with timing on. */
      planningMs?: number;
      executionMs?: number;
      /** True when every table of the dataset has planner statistics (ANALYZE ran after loading, decision S5). */
      statistics: boolean;
      sql: string;
    }
  | { ok: false; refused?: boolean; message: string; position?: number };

export interface ExplainOptions {
  analyze?: boolean;
  /** Per-node times and execution time (S6 toggle). Only meaningful with analyze. */
  timing?: boolean;
  /** B's analyzer verdict for the statement, when known (second opinion for ANALYZE). */
  verdict?: ReadOnlyVerdict | null;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | undefined => (typeof v === "string" && v ? v : undefined);

export function normalizePlanNode(n: Record<string, unknown>, id = "0"): PlanNodeView {
  const loops = num(n["Actual Loops"]);
  const rows = num(n["Actual Rows"]);
  const actual: PlanActual | undefined = loops !== null && rows !== null
    ? {
        rowsPerLoop: rows,
        loops,
        ...(num(n["Rows Removed by Filter"]) !== null ? { rowsRemovedByFilter: num(n["Rows Removed by Filter"])! } : {}),
        ...(num(n["Rows Removed by Join Filter"]) !== null ? { rowsRemovedByJoinFilter: num(n["Rows Removed by Join Filter"])! } : {}),
        ...(num(n["Actual Startup Time"]) !== null ? { startupMs: num(n["Actual Startup Time"])! } : {}),
        ...(num(n["Actual Total Time"]) !== null ? { totalMs: num(n["Actual Total Time"])! } : {}),
      }
    : undefined;
  const kids = Array.isArray(n.Plans) ? (n.Plans as Record<string, unknown>[]) : [];
  return {
    id,
    type: String(n["Node Type"] ?? "?"),
    operation: str(n.Operation),
    relation: str(n["Relation Name"]),
    alias: str(n.Alias),
    joinType: str(n["Join Type"]),
    strategy: str(n.Strategy),
    subplanName: str(n["Subplan Name"]),
    cteName: str(n["CTE Name"]),
    parentRelationship: str(n["Parent Relationship"]),
    indexName: str(n["Index Name"]),
    condition: str(n["Hash Cond"]) ?? str(n["Merge Cond"]) ?? str(n["Index Cond"]) ?? str(n["Join Filter"]) ?? str(n["Recheck Cond"]),
    filter: str(n.Filter),
    sortKey: Array.isArray(n["Sort Key"]) ? (n["Sort Key"] as string[]) : undefined,
    groupKey: Array.isArray(n["Group Key"]) ? (n["Group Key"] as string[]) : undefined,
    estimated: { startupCost: num(n["Startup Cost"]), totalCost: num(n["Total Cost"]), rows: num(n["Plan Rows"]), width: num(n["Plan Width"]) },
    actual,
    children: kids.map((k, i) => normalizePlanNode(k, `${id}.${i}`)),
    raw: n,
  };
}

/** Parse the single EXPLAIN (FORMAT JSON) cell (string or already-parsed JSON). */
export function parseExplainCell(cell: unknown): { root: Record<string, unknown>; top: Record<string, unknown> } | null {
  try {
    const v = typeof cell === "string" ? JSON.parse(cell) : cell;
    const top = (Array.isArray(v) ? v[0] : v) as Record<string, unknown> | undefined;
    const root = top?.Plan as Record<string, unknown> | undefined;
    return root ? { root, top: top! } : null;
  } catch {
    return null;
  }
}

/** EXPLAIN on a database handle (node tests use an in-process PGlite; the page uses explainQuery). */
export async function explainOn(db: SqlDb, sql: string, opts: ExplainOptions = {}): Promise<PlanResult> {
  const body = sql.trim().replace(/;\s*$/, "");
  if (!body) return { ok: false, message: "Write a query first." };
  const analyze = Boolean(opts.analyze);
  const timing = analyze && Boolean(opts.timing);
  if (analyze) {
    const safe = await checkVizSql(body, opts.verdict);
    if (!safe.ok) return { ok: false, refused: true, message: safe.message.replace("its steps are not executed here", "EXPLAIN ANALYZE is not run").replace(/^The visualizer only runs read-only queries/, "EXPLAIN ANALYZE runs the statement, so it is only allowed for read-only queries") };
  } else {
    // One statement only: a second statement would not be explained (and could not write anyway: the transaction is READ ONLY).
    const { lex, splitStatements } = await import("../../../workspace/adapters/sql/lexer");
    const lx = lex(body);
    if (lx.error) return { ok: false, message: lx.error };
    const n = splitStatements(lx.tokens).length;
    if (n !== 1) return { ok: false, refused: true, message: `EXPLAIN shows one statement at a time; this text has ${n}.` };
  }
  const options = analyze ? `ANALYZE, ${timing ? "" : "TIMING OFF, "}FORMAT JSON` : "FORMAT JSON";
  const text = `EXPLAIN (${options}) ${body}`;
  const prefix = text.length - body.length;
  try {
    const p = await runRaw(db, text, analyze ? { policy: "read-only" } : { readOnly: true });
    const st = await runRaw(db, "SELECT coalesce(bool_and(reltuples >= 0), false) FROM pg_class WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace", { readOnly: true });
    const stats = st.rows[0]?.[0] === true;
    const parsed = parseExplainCell(p.rows[0]?.[0]);
    if (!parsed) return { ok: false, message: "PostgreSQL returned no plan." };
    return {
      ok: true,
      source: "plan",
      analyzed: analyze,
      timing,
      root: normalizePlanNode(parsed.root),
      ...(timing && num(parsed.top["Planning Time"]) !== null ? { planningMs: num(parsed.top["Planning Time"])! } : {}),
      ...(timing && num(parsed.top["Execution Time"]) !== null ? { executionMs: num(parsed.top["Execution Time"])! } : {}),
      statistics: stats,
      sql: text,
    };
  } catch (err) {
    const e = err as { message?: string; position?: number; name?: string };
    const position = e.position && e.position > prefix ? e.position - prefix : undefined;
    return { ok: false, refused: e.name === "PolicyRefusal" || undefined, message: e.message ?? String(err), ...(position ? { position } : {}) };
  }
}

/** EXPLAIN in the browser, on the dataset's worker, with one time budget. */
export async function explainQuery(sql: string, opts: ExplainOptions & { dataset?: string; budgetMs?: number } = {}): Promise<PlanResult> {
  const { runWithBudget } = await import("../../browserDb");
  return runWithBudget<PlanResult>((db) => explainOn(db, sql, opts), () => ({ ok: false, message: "EXPLAIN took too long and was stopped." }), opts.dataset, opts.budgetMs);
}

/** The flat node list E's ExplanationInput.plan expects (estimates always; actuals only when ANALYZE ran). */
export function toExplanationPlan(res: PlanResult): ExplanationInput["plan"] | undefined {
  if (!res.ok) return undefined;
  const nodes: NonNullable<ExplanationInput["plan"]>["nodes"] = [];
  const walk = (n: PlanNodeView, parent?: PlanNodeView) => {
    nodes.push({
      type: n.type,
      ...(n.relation ? { relation: n.relation } : {}),
      estimatedRows: n.estimated.rows ?? 0,
      ...(n.actual ? { actualRows: n.actual.rowsPerLoop, loops: n.actual.loops } : {}),
      ...(n.subplanName ?? parent?.subplanName ? { subplanOf: n.subplanName ?? parent?.subplanName } : {}),
    });
    n.children.forEach((c) => walk(c, n));
  };
  walk(res.root);
  return { analyze: res.analyzed, nodes };
}
