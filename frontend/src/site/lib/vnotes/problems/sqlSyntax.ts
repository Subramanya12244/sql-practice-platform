/**
 * Relevant-syntax library: one short, generic PostgreSQL pattern per construct, authored once and shown in every problem
 * note whose reference query uses that construct. Patterns use placeholder names (`t`, `col`, `key`), never a solution.
 * Detection: structure from the query AST via `buildGraphs` flow kinds when the parser reads the statement, keyword scan of
 * the comment- and string-stripped SQL for functions and statements the flow does not model (and as the fallback).
 * Every pattern is executed against an empty scratch schema in src/test/vnotesProblemsSql.test.ts (PGlite), so it is valid SQL.
 */
import type { GraphResult } from "../../queryGraph";

export interface SyntaxEntry {
  key: string;
  title: string;
  /** Generic PostgreSQL. Runs against SYNTAX_SCRATCH_DDL (tables t, u with columns id, key, grp, col, val, ts, parent_id, name). */
  code: string;
  note: string;
}

/** Scratch tables the syntax patterns are written against (used by the test only). */
export const SYNTAX_SCRATCH_DDL =
  "CREATE TABLE t (id int PRIMARY KEY, key int, grp text, col text, val numeric, ts date, parent_id int, name text);" +
  "CREATE TABLE u (id int PRIMARY KEY, key int, grp text, col text, val numeric, ts date, parent_id int, name text);";

const S = (key: string, title: string, code: string, note: string): SyntaxEntry => ({ key, title, code, note });

export const SQL_SYNTAX: SyntaxEntry[] = [
  S("cte", "Common table expression", "WITH step AS (\n    SELECT grp, SUM(val) AS total\n    FROM t\n    GROUP BY grp\n)\nSELECT * FROM step;", "Name an intermediate result, then read it like a table."),
  S("recursive-cte", "Recursive CTE", "WITH RECURSIVE tree AS (\n    SELECT id, parent_id, 0 AS depth FROM t WHERE parent_id IS NULL   -- anchor\n    UNION ALL\n    SELECT c.id, c.parent_id, tree.depth + 1\n    FROM t c JOIN tree ON c.parent_id = tree.id                       -- recursive member\n)\nSELECT * FROM tree;", "The anchor runs once; the recursive member repeats until it adds no rows."),
  S("inner-join", "INNER JOIN", "SELECT t.col, u.col\nFROM t\nJOIN u ON u.key = t.key;", "Only rows with a partner on both sides."),
  S("left-join", "LEFT JOIN", "SELECT t.col, u.col\nFROM t\nLEFT JOIN u ON u.key = t.key;", "Every row of t; u columns are NULL where nothing matched."),
  S("right-join", "RIGHT JOIN", "SELECT t.col, u.col\nFROM t\nRIGHT JOIN u ON u.key = t.key;", "Every row of u; t columns are NULL where nothing matched."),
  S("full-join", "FULL OUTER JOIN", "SELECT t.col, u.col\nFROM t\nFULL OUTER JOIN u ON u.key = t.key;", "Unmatched rows from both sides survive."),
  S("cross-join", "CROSS JOIN", "SELECT t.col, u.col\nFROM t\nCROSS JOIN u;", "Every combination: rows(t) × rows(u)."),
  S("self-join", "Self join", "SELECT a.name AS child, b.name AS parent\nFROM t a\nLEFT JOIN t b ON b.id = a.parent_id;", "One table, two aliases, two roles."),
  S("lateral", "CROSS JOIN LATERAL", "SELECT t.id, top.val\nFROM t\nCROSS JOIN LATERAL (\n    SELECT u.val FROM u WHERE u.key = t.key\n    ORDER BY u.val DESC LIMIT 1\n) AS top;", "The subquery may use columns of t and runs per row of t."),
  S("group-by", "GROUP BY + aggregate", "SELECT grp, COUNT(*) AS n, SUM(val) AS total\nFROM t\nGROUP BY grp;", "One output row per group; non-grouped columns must be aggregated."),
  S("having", "HAVING", "SELECT grp, SUM(val) AS total\nFROM t\nGROUP BY grp\nHAVING SUM(val) > 100;", "Filters groups, after aggregation (WHERE filters rows, before)."),
  S("count-distinct", "COUNT(DISTINCT …)", "SELECT grp, COUNT(DISTINCT key) AS distinct_keys\nFROM t\nGROUP BY grp;", "Each distinct non-NULL value counts once."),
  S("filter", "Conditional aggregate", "SELECT grp,\n       COUNT(*) FILTER (WHERE val > 0) AS positive,\n       SUM(CASE WHEN val > 0 THEN val ELSE 0 END) AS positive_total\nFROM t\nGROUP BY grp;", "Aggregate only the rows that meet a condition."),
  S("scalar-subquery", "Scalar subquery in a comparison", "SELECT *\nFROM t\nWHERE val > (SELECT AVG(val) FROM t);", "The subquery returns one value, computed over the whole table."),
  S("in-subquery", "IN (subquery)", "SELECT *\nFROM t\nWHERE key IN (SELECT key FROM u);", "Keep rows whose value appears in the subquery's result."),
  S("exists", "NOT EXISTS (anti-join)", "SELECT *\nFROM t\nWHERE NOT EXISTS (\n    SELECT 1 FROM u WHERE u.key = t.key\n);", "Correlated: checked per row of t; NULL-safe, unlike NOT IN."),
  S("derived-table", "Subquery in FROM", "SELECT s.grp, s.total\nFROM (\n    SELECT grp, SUM(val) AS total FROM t GROUP BY grp\n) AS s;", "A derived table needs an alias."),
  S("window-rank", "Ranking window", "SELECT grp, id, val,\n       RANK() OVER (PARTITION BY grp ORDER BY val DESC) AS rnk\nFROM t;", "Rank inside each partition; every input row is kept."),
  S("window-agg", "Aggregate window (running / total)", "SELECT ts, val,\n       SUM(val) OVER (ORDER BY ts ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running,\n       SUM(val) OVER () AS grand_total\nFROM t;", "OVER (ORDER BY …) accumulates; OVER () spans all rows."),
  S("window-offset", "LAG / LEAD", "SELECT id, ts,\n       LAG(ts)  OVER (PARTITION BY grp ORDER BY ts) AS prev_ts,\n       LEAD(ts) OVER (PARTITION BY grp ORDER BY ts) AS next_ts\nFROM t;", "Read the previous or next row in the window order."),
  S("named-window", "Named WINDOW", "SELECT id, AVG(val) OVER w AS moving_avg\nFROM t\nWINDOW w AS (ORDER BY ts ROWS BETWEEN 2 PRECEDING AND CURRENT ROW);", "Define the window once, reuse it with OVER w."),
  S("union", "UNION / UNION ALL", "SELECT col FROM t\nUNION          -- UNION ALL keeps duplicates\nSELECT col FROM u;", "Same number of columns, compatible types; names come from the first query."),
  S("intersect-except", "INTERSECT / EXCEPT", "SELECT key FROM t\nINTERSECT\nSELECT key FROM u\nEXCEPT\nSELECT key FROM t WHERE val < 0;", "INTERSECT binds tighter than EXCEPT and UNION."),
  S("case", "CASE expression", "SELECT id,\n       CASE WHEN val < 20 THEN 'low'\n            WHEN val < 50 THEN 'mid'\n            ELSE 'high'\n       END AS band\nFROM t;", "The first true WHEN wins."),
  S("coalesce", "COALESCE / NULLIF", "SELECT COALESCE(val, 0) AS val_or_zero,\n       val / NULLIF(key, 0) AS safe_ratio\nFROM t;", "Replace NULL; turn a zero divisor into NULL."),
  S("null-test", "IS NULL test", "SELECT *\nFROM t\nWHERE parent_id IS NULL;", "= NULL is never true; use IS NULL."),
  S("round", "ROUND with numeric", "SELECT ROUND(SUM(val)::numeric, 2) AS total\nFROM t;", "ROUND(x, 2) takes numeric; cast double/real first."),
  S("concat", "String concatenation", "SELECT name || ' (' || col || ')' AS label,   -- NULL if any part is NULL\n       CONCAT(name, ' ', col) AS label2       -- NULL parts become ''\nFROM t;", "|| propagates NULL; CONCAT does not."),
  S("string-agg", "STRING_AGG", "SELECT grp, STRING_AGG(name, ', ' ORDER BY name) AS names\nFROM t\nGROUP BY grp;", "One text per group; order inside the call."),
  S("string-fns", "Text functions", "SELECT UPPER(name), LENGTH(name), SPLIT_PART(name, ' ', 1),\n       REPLACE(col, '-', ''), TRIM(col)\nFROM t;", "Common PostgreSQL text functions."),
  S("like", "LIKE / ILIKE / regex", "SELECT name\nFROM t\nWHERE name ILIKE 'a%'      -- % any text, _ one character\n   OR col ~ '^[0-9]+$';     -- POSIX regular expression", "ILIKE ignores case."),
  S("date-trunc", "DATE_TRUNC", "SELECT DATE_TRUNC('month', ts)::date AS month, SUM(val)\nFROM t\nGROUP BY DATE_TRUNC('month', ts);", "Round dates down to the start of a period."),
  S("extract", "EXTRACT", "SELECT EXTRACT(YEAR FROM ts) AS yr, EXTRACT(QUARTER FROM ts) AS q\nFROM t;", "One field of a date or interval."),
  S("date-arith", "Date arithmetic", "SELECT ts - DATE '1998-01-01' AS days_between,\n       ts + 7 AS week_later,\n       ts - INTERVAL '6 months' AS six_months_before\nFROM t;", "date − date = days (integer); intervals use calendar units."),
  S("generate-series", "GENERATE_SERIES calendar", "SELECT d::date AS day\nFROM GENERATE_SERIES(DATE '1997-01-01', DATE '1997-01-31', INTERVAL '1 day') AS d;", "A row for every period, to LEFT JOIN facts onto."),
  S("percentile", "Ordered-set aggregate", "SELECT grp,\n       PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY val) AS median\nFROM t\nGROUP BY grp;", "Median and other percentiles per group."),
  S("order-limit", "ORDER BY + LIMIT", "SELECT *\nFROM t\nORDER BY val DESC, id\nLIMIT 10;", "Sort first; a tie-breaker makes the cut deterministic."),
  S("distinct", "DISTINCT", "SELECT DISTINCT grp, col\nFROM t;", "Duplicate rows removed."),
  S("insert", "INSERT … RETURNING", "INSERT INTO t (id, name)\nVALUES (1, 'a'), (2, 'b')\nRETURNING id, name;", "Multi-row insert that reports what it added."),
  S("upsert", "INSERT … ON CONFLICT", "INSERT INTO t (id, name)\nVALUES (1, 'a')\nON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name\nRETURNING id, name;", "Needs a unique constraint on the conflict target."),
  S("update", "UPDATE … FROM", "UPDATE t\nSET val = t.val * 1.1\nFROM u\nWHERE u.key = t.key\nRETURNING t.id, t.val;", "Join other tables to pick rows and values."),
  S("delete", "DELETE … RETURNING", "DELETE FROM t\nWHERE val < 1\nRETURNING id;", "Without WHERE every row is deleted."),
  S("ddl", "CREATE TABLE AS / ALTER TABLE", "CREATE TABLE t_summary AS\nSELECT grp, SUM(val) AS total FROM t GROUP BY grp;\nALTER TABLE t_summary ADD PRIMARY KEY (grp);\nALTER TABLE t_summary ADD CONSTRAINT total_nonneg CHECK (total >= 0);", "Create from a query, then add keys and constraints."),
];
export const SYNTAX_BY_KEY: Record<string, SyntaxEntry> = Object.fromEntries(SQL_SYNTAX.map((s) => [s.key, s]));

/** SQL with comments removed and string literals emptied, so keywords inside text don't count. */
export const stripSql = (sql: string) =>
  sql.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, " ").replace(/'(?:[^']|'')*'/g, "''");

/** SQL as the parser should see it: no comments, no trailing semicolon. */
export const parsableSql = (sql: string) => sql.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, "").replace(/[;\s]+$/, "").trim();

const KEYWORDS: [string, RegExp][] = [
  ["recursive-cte", /\bwith\s+recursive\b/],
  ["cte", /\bwith\s+(?!recursive)\w+\s+as\s*\(/],
  ["lateral", /\blateral\b/],
  ["full-join", /\bfull\s+(outer\s+)?join\b/],
  ["right-join", /\bright\s+(outer\s+)?join\b/],
  ["left-join", /\bleft\s+(outer\s+)?join\b/],
  ["cross-join", /\bcross\s+join\b(?!\s+lateral)/],
  ["inner-join", /(?<!left |right |full |outer |cross |natural )\b(inner\s+)?join\b/],
  ["group-by", /\bgroup\s+by\b/],
  ["having", /\bhaving\b/],
  ["count-distinct", /\bcount\s*\(\s*distinct\b/],
  ["filter", /\bfilter\s*\(\s*where\b|\bsum\s*\(\s*case\b/],
  ["exists", /\bexists\s*\(/],
  ["in-subquery", /\bin\s*\(\s*select\b/],
  ["window-rank", /\b(rank|dense_rank|row_number|ntile|percent_rank|cume_dist)\s*\(\s*\)/],
  ["window-offset", /\b(lag|lead|first_value|last_value)\s*\(/],
  ["named-window", /\bwindow\s+\w+\s+as\s*\(/],
  ["window-agg", /\b(sum|avg|count|min|max)\s*\([^()]*\)\s*over\b/],
  ["intersect-except", /\b(intersect|except)\b/],
  ["union", /\bunion\b/],
  ["case", /\bcase\s+when\b|\bcase\s+\w+\s+when\b/],
  ["coalesce", /\b(coalesce|nullif)\s*\(/],
  ["null-test", /\bis\s+(not\s+)?null\b/],
  ["round", /\bround\s*\(/],
  ["concat", /\|\||\bconcat\s*\(/],
  ["string-agg", /\bstring_agg\s*\(/],
  ["string-fns", /\b(upper|lower|length|char_length|trim|replace|substring|position|split_part|to_char|left)\s*\(/],
  ["like", /\b(i?like)\b|\s~\s/],
  ["date-trunc", /\bdate_trunc\s*\(/],
  ["extract", /\bextract\s*\(/],
  ["date-arith", /\binterval\b|\bage\s*\(|\b\w*date\w*\s*-\s*\w*date\b|\bcurrent_date\b/],
  ["generate-series", /\bgenerate_series\s*\(/],
  ["percentile", /\bwithin\s+group\b/],
  ["upsert", /\bon\s+conflict\b/],
  ["insert", /\binsert\s+into\b/],
  ["update", /\bupdate\s+\w+\s+set\b/],
  ["delete", /\bdelete\s+from\b/],
  ["ddl", /\b(create\s+table|alter\s+table)\b/],
  ["order-limit", /\blimit\s+\d+/],
  ["distinct", /\bselect\s+distinct\b/],
];

/**
 * Constructs used by the reference query, most structural first. `graph` (from buildGraphs) contributes the structure it
 * knows (CTE, joins, grouping, HAVING, windows, subqueries, set operations); the keyword scan adds the rest.
 */
export function detectSyntax(sql: string, graph: GraphResult | null): string[] {
  const s = stripSql(sql).toLowerCase().replace(/\s+/g, " ");
  const found = new Set<string>();
  if (graph?.ok) {
    for (const n of graph.flow.nodes) {
      if (n.kind === "cte") found.add(n.detail.includes("recursive") ? "recursive-cte" : "cte");
      if (n.kind === "join") {
        const t = n.title.toLowerCase();
        found.add(t.includes("left") ? "left-join" : t.includes("right") ? "right-join" : t.includes("full") ? "full-join" : t.includes("cross") ? "cross-join" : "inner-join");
      }
      if (n.kind === "group" && n.title === "GROUP BY") found.add("group-by");
      if (n.kind === "having") found.add("having");
      if (n.kind === "window") found.add(/\b(rank|dense_rank|row_number|ntile|percent_rank|cume_dist)\s*\(/i.test(n.detail.join(" ")) ? "window-rank" : "window-agg");
      if (n.kind === "subquery") found.add("derived-table");
      if (n.kind === "where" && n.detail.some((d) => /subquer/.test(d))) {
        const w = n.detail[0].toLowerCase();
        found.add(/\bexists\b/.test(w) ? "exists" : /\bin\s*\(\s*select\b/.test(w) ? "in-subquery" : "scalar-subquery");
      }
      if (n.kind === "setop") found.add(/intersect|except/i.test(n.title) ? "intersect-except" : "union");
    }
    if (graph.rel.joins.some((j) => j.left === j.right && !j.left.startsWith("("))) found.add("self-join");
  }
  for (const [k, re] of KEYWORDS) if (re.test(s)) found.add(k);
  // A scalar subquery compared with an aggregate value, found by text when the parser could not read the statement.
  if (!graph?.ok && /[<>=]\s*\(\s*select\b/.test(s)) found.add("scalar-subquery");
  if (found.has("lateral")) found.delete("cross-join");
  if (found.has("upsert")) found.delete("insert");
  if (found.has("recursive-cte")) found.delete("cte");
  return SQL_SYNTAX.map((e) => e.key).filter((k) => found.has(k));
}
