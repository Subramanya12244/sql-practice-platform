/**
 * Supported-syntax registry: the single place that decides what the visualizer covers. Every entry names the test that backs its
 * status (src/test/sqlvizParseRegistry.test.ts runs one probe query per entry and checks the feature is detected and handled as listed).
 *
 * level: full = structure + executed/derived stages; structure-only = block tree, clauses and highlight, stages illustrative;
 * unsupported = an honest fallback message. stageLabel is the best label C may give a stage for this feature (never better).
 */
import type { Fallback, FallbackReason, SupportLevel, SyntaxFeature, SyntaxFeatureId } from "./types";

const T = "src/test/sqlvizParseRegistry.test.ts";
const BOTH = ["libpg-query", "pgsql-ast-parser"] as const;
const LPQ = ["libpg-query"] as const;

type Entry = Omit<SyntaxFeature, "id" | "test" | "backends" | "status"> & { backends?: readonly ("libpg-query" | "pgsql-ast-parser")[]; status?: SyntaxFeature["status"] };
const full = (label: string, extra: Partial<Entry> = {}): Entry => ({ label, level: "full", stageLabel: "executed", ...extra });
const structure = (label: string, note: string, extra: Partial<Entry> = {}): Entry => ({ label, level: "structure-only", stageLabel: "illustrative", status: "partial", note, ...extra });
const unsupported = (label: string, note: string): Entry => ({ label, level: "unsupported", stageLabel: "none", status: "unsupported", note });

const ENTRIES: Record<SyntaxFeatureId, Entry> = {
  "select": full("SELECT", { backends: BOTH }),
  "values": full("VALUES list"),
  "table-stmt": full("TABLE statement"),
  "cte": full("Common table expression (WITH)", { backends: BOTH }),
  "cte-multiple": full("Several CTEs"),
  "cte-chained": full("CTE reading another CTE"),
  "cte-recursive": full("Recursive CTE (WITH RECURSIVE)", { backends: LPQ }),
  "cte-materialized": structure("CTE with [NOT] MATERIALIZED", "The hint changes how PostgreSQL plans the CTE, not its result; stages treat it like a plain CTE.", { backends: LPQ }),
  "cte-nested": structure("WITH inside a subquery", "Nested WITH blocks are shown; their stages are illustrative."),
  "cte-search-cycle": structure("SEARCH / CYCLE clause", "The extra ordering or cycle columns are not explained step by step."),
  "cte-data-modifying": unsupported("Data-changing CTE (INSERT/UPDATE/DELETE in WITH)", "The visualizer never runs SQL that changes data."),
  "subquery-scalar": full("Scalar subquery"),
  "subquery-in": full("IN subquery"),
  "subquery-not-in": full("NOT IN subquery"),
  "subquery-exists": full("EXISTS subquery"),
  "subquery-not-exists": full("NOT EXISTS subquery"),
  "subquery-any-all": full("ANY / ALL / SOME subquery"),
  "subquery-correlated": full("Correlated subquery", { note: "Evaluated for sampled outer rows." }),
  "subquery-from": full("Subquery in FROM (derived table)"),
  "subquery-nested": full("Subquery inside a subquery"),
  "lateral": full("LATERAL subquery"),
  "join-inner": full("INNER JOIN"),
  "join-left": full("LEFT JOIN"),
  "join-right": full("RIGHT JOIN"),
  "join-full": full("FULL OUTER JOIN"),
  "join-cross": full("CROSS JOIN"),
  "join-comma": full("Comma join (FROM a, b)"),
  "join-natural": full("NATURAL JOIN", { backends: LPQ }),
  "join-using": full("JOIN … USING"),
  "join-self": full("Self join"),
  "join-multi-condition": full("Join with several conditions"),
  "join-parenthesised": structure("Parenthesised join", "Nested join groups are shown; their stages are illustrative.", { backends: LPQ }),
  "where": full("WHERE"),
  "group-by": full("GROUP BY"),
  "group-by-implicit": full("Aggregate without GROUP BY"),
  "group-by-ordinal": full("GROUP BY position (GROUP BY 1)"),
  "group-by-alias": full("GROUP BY output alias"),
  "grouping-sets": structure("GROUPING SETS / ROLLUP / CUBE", "Several grouping levels in one query; the levels are shown, not executed one by one.", { backends: LPQ }),
  "rollup": structure("ROLLUP", "Several grouping levels in one query; the levels are shown, not executed one by one."),
  "cube": structure("CUBE", "Several grouping levels in one query; the levels are shown, not executed one by one."),
  "having": full("HAVING"),
  "aggregate": full("Aggregate function"),
  "aggregate-distinct": full("Aggregate with DISTINCT"),
  "aggregate-filter": full("Aggregate with FILTER (WHERE …)"),
  "aggregate-ordered": full("Ordered aggregate (string_agg(… ORDER BY …))"),
  "within-group": full("WITHIN GROUP (ordered-set aggregate)"),
  "case": full("CASE expression"),
  "case-nested": full("Nested CASE"),
  "cast": full("Type cast (:: or CAST)"),
  "window": full("Window function"),
  "window-partition": full("Window PARTITION BY"),
  "window-order": full("Window ORDER BY"),
  "window-frame": full("Window frame (ROWS / RANGE / GROUPS)", { backends: LPQ }),
  "window-frame-exclude": full("Window frame EXCLUDE", { backends: LPQ }),
  "window-named": full("Named window (WINDOW w AS …)", { backends: LPQ }),
  "distinct": full("DISTINCT"),
  "distinct-on": full("DISTINCT ON"),
  "union": full("UNION"),
  "union-all": full("UNION ALL"),
  "intersect": full("INTERSECT", { backends: LPQ }),
  "except": full("EXCEPT", { backends: LPQ }),
  "setop-mixed": full("Mixed set operators", { backends: LPQ }),
  "setop-parenthesised": full("Parenthesised set-operation input", { backends: LPQ }),
  "setop-tail": full("ORDER BY / LIMIT after a set operation"),
  "order-by": full("ORDER BY"),
  "limit": full("LIMIT"),
  "offset": full("OFFSET"),
  "fetch": full("FETCH FIRST"),
  "fetch-with-ties": structure("FETCH … WITH TIES", "Rows tied with the last kept row are kept; shown, not traced row by row.", { backends: LPQ }),
  "locking": structure("FOR UPDATE / FOR SHARE", "Row locks are not visualised; the statement is not read-only."),
  "set-returning-function": structure("Function in FROM (generate_series …)", "The function's rows are shown as a source; no per-row trace."),
  "volatile-function": structure("Volatile function (random(), clock_timestamp() …)", "Each run returns different values, so intermediate steps cannot be re-run faithfully."),
  "dml": unsupported("INSERT / UPDATE / DELETE / MERGE", "The visualizer never runs SQL that changes data."),
  "ddl": unsupported("CREATE / ALTER / DROP", "The visualizer never runs SQL that changes the schema."),
  "utility": unsupported("Utility statement (SET, COPY …)", "Only queries can be visualized."),
};

export const SYNTAX_REGISTRY: Readonly<Record<SyntaxFeatureId, SyntaxFeature>> = Object.fromEntries(
  (Object.entries(ENTRIES) as [SyntaxFeatureId, Entry][]).map(([id, e]) => [id, { id, test: T, backends: [...(e.backends ?? LPQ)], status: e.status ?? "tested", label: e.label, level: e.level, stageLabel: e.stageLabel, ...(e.note ? { note: e.note } : {}) }]),
) as Record<SyntaxFeatureId, SyntaxFeature>;

const RANK: Record<SupportLevel, number> = { full: 0, "explain-only": 1, "structure-only": 2, unsupported: 3 };

export function featureLevel(id: SyntaxFeatureId): SupportLevel {
  return ENTRIES[id]?.level ?? "unsupported";
}

export function worstLevel(a: SupportLevel, b: SupportLevel): SupportLevel {
  return RANK[a] >= RANK[b] ? a : b;
}

/** Plain learner-facing sentence for a fallback reason. */
export function fallbackMessage(r: FallbackReason): string {
  switch (r.code) {
    case "empty": return "The query is empty. Write a SELECT query to visualize it.";
    case "parse-error": return `PostgreSQL cannot read this query: ${r.message}.`;
    case "multi-statement": return `This text has ${r.count} statements. Visualize one statement at a time.`;
    case "not-a-query": return r.statementKind === "dml" ? "This statement changes data. The visualizer only runs queries that read data." : r.statementKind === "ddl" ? "This statement changes the database schema. Only queries can be visualized." : "Only queries (SELECT, WITH, VALUES) can be visualized.";
    case "unsupported-feature": {
      const f = SYNTAX_REGISTRY[r.feature];
      return f ? `${f.label}: ${f.note ?? (f.level === "unsupported" ? "not supported by the visualizer." : "shown as structure only.")}` : "This part of the query is not supported by the visualizer.";
    }
    case "parser-unavailable": return `The full SQL parser could not load, so the structure shown is limited${r.feature ? ` (${SYNTAX_REGISTRY[r.feature]?.label ?? r.feature})` : ""}.`;
    case "volatile-function": return `The query calls ${r.names.join(", ")}, which return different values on each run, so intermediate steps cannot be re-run faithfully.`;
    case "data-modifying": return "This query contains a data-changing part. The visualizer never runs SQL that changes data.";
    case "too-complex": return `This query is too large to visualize step by step (${r.value} ${r.limit}; the limit is ${r.max}).`;
    case "unresolved-reference": return `${r.ref} could not be matched to a table in the query.`;
    case "cancelled": return "The analysis was cancelled.";
  }
}

export function withMessage(f: Fallback): Fallback {
  return f.message ? f : { ...f, message: fallbackMessage(f.reason) };
}
