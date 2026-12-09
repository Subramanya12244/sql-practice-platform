/**
 * PostgreSQL keywords and functions for the editor: one list shared by the highlighter (Monarch grammar) and completion.
 * Every entry is real PostgreSQL syntax (PostgreSQL 18 docs, Appendix C and chapter 9). There is no "SELF JOIN": a self join is
 * an ordinary JOIN of a table with itself.
 */
import type { CursorScope } from "../sqlviz/types";

/** Every keyword the highlighter colours as a keyword (upper case). */
export const PG_KEYWORDS = [
  "ALL", "AND", "ANY", "ARRAY", "AS", "ASC", "ASYMMETRIC", "AT", "BETWEEN", "BOTH", "BY", "CASE", "CAST", "COLLATE", "CROSS", "CUBE",
  "CURRENT", "CURRENT_DATE", "CURRENT_ROW", "CURRENT_TIME", "CURRENT_TIMESTAMP", "CYCLE", "DEFAULT", "DELETE", "DESC", "DISTINCT", "DO",
  "ELSE", "END", "ESCAPE", "EXCEPT", "EXCLUDE", "EXISTS", "EXPLAIN", "FALSE", "FETCH", "FILTER", "FIRST", "FOLLOWING", "FOR", "FROM",
  "FULL", "GROUP", "GROUPING", "GROUPS", "HAVING", "ILIKE", "IN", "INNER", "INSERT", "INTERSECT", "INTERVAL", "INTO", "IS", "ISNULL",
  "JOIN", "KEY", "LAST", "LATERAL", "LEADING", "LEFT", "LIKE", "LIMIT", "LOCALTIME", "LOCALTIMESTAMP", "MATERIALIZED", "NATURAL", "NEXT",
  "NO", "NOT", "NOTNULL", "NULL", "NULLS", "OF", "OFFSET", "ON", "ONLY", "OR", "ORDER", "OTHERS", "OUTER", "OVER", "OVERLAPS",
  "PARTITION", "PRECEDING", "RANGE", "RECURSIVE", "RETURNING", "RIGHT", "ROLLUP", "ROW", "ROWS", "SEARCH", "SELECT", "SET", "SETS",
  "SHARE", "SIMILAR", "SOME", "SYMMETRIC", "TABLE", "TABLESAMPLE", "THEN", "TIES", "TO", "TRAILING", "TRUE", "UNBOUNDED", "UNION",
  "UNIQUE", "UNKNOWN", "UPDATE", "USING", "VALUES", "VARIADIC", "WHEN", "WHERE", "WINDOW", "WITH", "WITHIN", "WITHOUT", "ZONE",
  "ANALYZE", "VERBOSE", "FORMAT", "BUFFERS", "COSTS",
] as const;

/** Type names the highlighter colours as types. */
export const PG_TYPES = [
  "BIGINT", "BIGSERIAL", "BOOLEAN", "BOOL", "CHAR", "CHARACTER", "DATE", "DECIMAL", "DOUBLE", "PRECISION", "FLOAT", "INT", "INTEGER",
  "JSON", "JSONB", "NUMERIC", "REAL", "SERIAL", "SMALLINT", "TEXT", "TIME", "TIMESTAMP", "TIMESTAMPTZ", "UUID", "VARCHAR", "VARYING",
  "BYTEA", "INTERVAL",
] as const;

export interface FnInfo { name: string; kind: "aggregate" | "window" | "scalar"; signature: string }

/** Functions offered by completion (built-in PostgreSQL functions only). */
export const PG_FUNCTIONS: FnInfo[] = [
  { name: "COUNT", kind: "aggregate", signature: "COUNT(* | expr)" },
  { name: "SUM", kind: "aggregate", signature: "SUM(expr)" },
  { name: "AVG", kind: "aggregate", signature: "AVG(expr)" },
  { name: "MIN", kind: "aggregate", signature: "MIN(expr)" },
  { name: "MAX", kind: "aggregate", signature: "MAX(expr)" },
  { name: "STRING_AGG", kind: "aggregate", signature: "STRING_AGG(expr, delimiter)" },
  { name: "ARRAY_AGG", kind: "aggregate", signature: "ARRAY_AGG(expr)" },
  { name: "BOOL_AND", kind: "aggregate", signature: "BOOL_AND(expr)" },
  { name: "BOOL_OR", kind: "aggregate", signature: "BOOL_OR(expr)" },
  { name: "STDDEV", kind: "aggregate", signature: "STDDEV(expr)" },
  { name: "VARIANCE", kind: "aggregate", signature: "VARIANCE(expr)" },
  { name: "PERCENTILE_CONT", kind: "aggregate", signature: "PERCENTILE_CONT(fraction) WITHIN GROUP (ORDER BY expr)" },
  { name: "PERCENTILE_DISC", kind: "aggregate", signature: "PERCENTILE_DISC(fraction) WITHIN GROUP (ORDER BY expr)" },
  { name: "MODE", kind: "aggregate", signature: "MODE() WITHIN GROUP (ORDER BY expr)" },
  { name: "ROW_NUMBER", kind: "window", signature: "ROW_NUMBER() OVER (...)" },
  { name: "RANK", kind: "window", signature: "RANK() OVER (...)" },
  { name: "DENSE_RANK", kind: "window", signature: "DENSE_RANK() OVER (...)" },
  { name: "PERCENT_RANK", kind: "window", signature: "PERCENT_RANK() OVER (...)" },
  { name: "CUME_DIST", kind: "window", signature: "CUME_DIST() OVER (...)" },
  { name: "NTILE", kind: "window", signature: "NTILE(buckets) OVER (...)" },
  { name: "LAG", kind: "window", signature: "LAG(expr [, offset [, default]]) OVER (...)" },
  { name: "LEAD", kind: "window", signature: "LEAD(expr [, offset [, default]]) OVER (...)" },
  { name: "FIRST_VALUE", kind: "window", signature: "FIRST_VALUE(expr) OVER (...)" },
  { name: "LAST_VALUE", kind: "window", signature: "LAST_VALUE(expr) OVER (...)" },
  { name: "NTH_VALUE", kind: "window", signature: "NTH_VALUE(expr, n) OVER (...)" },
  { name: "COALESCE", kind: "scalar", signature: "COALESCE(value, ...)" },
  { name: "NULLIF", kind: "scalar", signature: "NULLIF(a, b)" },
  { name: "GREATEST", kind: "scalar", signature: "GREATEST(value, ...)" },
  { name: "LEAST", kind: "scalar", signature: "LEAST(value, ...)" },
  { name: "ROUND", kind: "scalar", signature: "ROUND(numeric [, digits])" },
  { name: "TRUNC", kind: "scalar", signature: "TRUNC(numeric [, digits])" },
  { name: "ABS", kind: "scalar", signature: "ABS(x)" },
  { name: "CEIL", kind: "scalar", signature: "CEIL(x)" },
  { name: "FLOOR", kind: "scalar", signature: "FLOOR(x)" },
  { name: "LENGTH", kind: "scalar", signature: "LENGTH(text)" },
  { name: "LOWER", kind: "scalar", signature: "LOWER(text)" },
  { name: "UPPER", kind: "scalar", signature: "UPPER(text)" },
  { name: "TRIM", kind: "scalar", signature: "TRIM(text)" },
  { name: "SUBSTRING", kind: "scalar", signature: "SUBSTRING(text FROM start FOR length)" },
  { name: "CONCAT", kind: "scalar", signature: "CONCAT(value, ...)" },
  { name: "REPLACE", kind: "scalar", signature: "REPLACE(text, from, to)" },
  { name: "SPLIT_PART", kind: "scalar", signature: "SPLIT_PART(text, delimiter, n)" },
  { name: "POSITION", kind: "scalar", signature: "POSITION(substring IN text)" },
  { name: "EXTRACT", kind: "scalar", signature: "EXTRACT(field FROM source)" },
  { name: "DATE_PART", kind: "scalar", signature: "DATE_PART(field, source)" },
  { name: "DATE_TRUNC", kind: "scalar", signature: "DATE_TRUNC(field, source)" },
  { name: "AGE", kind: "scalar", signature: "AGE(timestamp [, timestamp])" },
  { name: "TO_CHAR", kind: "scalar", signature: "TO_CHAR(value, format)" },
  { name: "NOW", kind: "scalar", signature: "NOW()" },
  { name: "GENERATE_SERIES", kind: "scalar", signature: "GENERATE_SERIES(start, stop [, step])" },
];

/** Keywords offered at a position, by clause. Multi-word phrases are offered as one item. */
const AFTER: Record<CursorScope["clause"] | "start" | "after-relation", string[]> = {
  start: ["SELECT", "WITH", "WITH RECURSIVE", "VALUES", "EXPLAIN", "TABLE"],
  with: ["AS", "MATERIALIZED", "NOT MATERIALIZED", "SELECT", "RECURSIVE"],
  select: ["DISTINCT", "DISTINCT ON", "AS", "CASE", "WHEN", "THEN", "ELSE", "END", "FROM", "OVER", "PARTITION BY", "FILTER", "WITHIN GROUP", "CAST", "NULL", "AND", "OR", "NOT", "IS NULL", "IS NOT NULL", "EXISTS", "IN", "INTERVAL"],
  from: ["JOIN", "INNER JOIN", "LEFT JOIN", "RIGHT JOIN", "FULL JOIN", "CROSS JOIN", "LATERAL", "ON", "USING", "AS", "WHERE", "GROUP BY", "ORDER BY", "LIMIT", "UNION", "UNION ALL", "INTERSECT", "EXCEPT"],
  "after-relation": ["AS", "JOIN", "INNER JOIN", "LEFT JOIN", "RIGHT JOIN", "FULL JOIN", "CROSS JOIN", "ON", "USING", "WHERE", "GROUP BY", "HAVING", "WINDOW", "ORDER BY", "LIMIT", "OFFSET", "UNION", "UNION ALL", "INTERSECT", "EXCEPT"],
  "join-on": ["AND", "OR", "NOT", "IS NULL", "IS NOT NULL", "JOIN", "LEFT JOIN", "WHERE", "GROUP BY", "ORDER BY"],
  where: ["AND", "OR", "NOT", "IN", "NOT IN", "EXISTS", "NOT EXISTS", "BETWEEN", "LIKE", "ILIKE", "IS NULL", "IS NOT NULL", "IS DISTINCT FROM", "ANY", "ALL", "CASE", "GROUP BY", "ORDER BY", "LIMIT", "UNION", "UNION ALL"],
  "group-by": ["ROLLUP", "CUBE", "GROUPING SETS", "HAVING", "ORDER BY", "LIMIT", "WINDOW"],
  having: ["AND", "OR", "NOT", "IN", "EXISTS", "BETWEEN", "IS NULL", "ORDER BY", "LIMIT"],
  window: ["AS", "PARTITION BY", "ORDER BY", "ROWS", "RANGE", "GROUPS", "BETWEEN", "UNBOUNDED PRECEDING", "CURRENT ROW", "UNBOUNDED FOLLOWING"],
  "order-by": ["ASC", "DESC", "NULLS FIRST", "NULLS LAST", "LIMIT", "OFFSET", "FETCH FIRST"],
  values: ["DEFAULT", "NULL"],
  other: ["LIMIT", "OFFSET", "FETCH FIRST", "ROWS ONLY", "WITH TIES"],
};

export function keywordsFor(key: keyof typeof AFTER): string[] {
  return AFTER[key];
}

/** Window-frame words make sense only inside OVER (...) — offered in select when the text before the cursor has an open OVER. */
export const FRAME_WORDS = ["PARTITION BY", "ORDER BY", "ROWS BETWEEN", "RANGE BETWEEN", "GROUPS BETWEEN", "UNBOUNDED PRECEDING", "CURRENT ROW", "UNBOUNDED FOLLOWING", "EXCLUDE CURRENT ROW"];
