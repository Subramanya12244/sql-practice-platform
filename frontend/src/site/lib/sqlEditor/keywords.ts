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

export interface FnInfo {
  name: string;
  kind: "aggregate" | "window" | "scalar";
  signature: string;
  /** Parameter names in call order, as they appear in `signature` (signature help highlights the active one). A last "..." means variadic. */
  params: string[];
  /** One plain-English sentence (completion documentation, hover and signature help). */
  doc: string;
  /** Words that separate arguments besides commas (SQL-standard forms such as `SUBSTRING(text FROM start FOR length)`). */
  kwSeps?: string[];
}

/** Functions offered by completion (built-in PostgreSQL functions only; PostgreSQL 18 docs, chapter 9). */
export const PG_FUNCTIONS: FnInfo[] = [
  { name: "COUNT", kind: "aggregate", signature: "COUNT(* | expr)", params: ["* | expr"], doc: "Counts rows (*) or the non-NULL values of expr in each group." },
  { name: "SUM", kind: "aggregate", signature: "SUM(expr)", params: ["expr"], doc: "Adds up the non-NULL values in each group; NULL when every value is NULL." },
  { name: "AVG", kind: "aggregate", signature: "AVG(expr)", params: ["expr"], doc: "Arithmetic mean of the non-NULL values in each group." },
  { name: "MIN", kind: "aggregate", signature: "MIN(expr)", params: ["expr"], doc: "Smallest non-NULL value in each group." },
  { name: "MAX", kind: "aggregate", signature: "MAX(expr)", params: ["expr"], doc: "Largest non-NULL value in each group." },
  { name: "STRING_AGG", kind: "aggregate", signature: "STRING_AGG(expr, delimiter)", params: ["expr", "delimiter"], doc: "Joins the non-NULL text values of each group, separated by delimiter (add ORDER BY inside to fix the order)." },
  { name: "ARRAY_AGG", kind: "aggregate", signature: "ARRAY_AGG(expr)", params: ["expr"], doc: "Collects the values of each group, NULLs included, into an array." },
  { name: "BOOL_AND", kind: "aggregate", signature: "BOOL_AND(expr)", params: ["expr"], doc: "True when every non-NULL value in the group is true." },
  { name: "BOOL_OR", kind: "aggregate", signature: "BOOL_OR(expr)", params: ["expr"], doc: "True when at least one non-NULL value in the group is true." },
  { name: "STDDEV", kind: "aggregate", signature: "STDDEV(expr)", params: ["expr"], doc: "Sample standard deviation of the non-NULL values (same as STDDEV_SAMP)." },
  { name: "VARIANCE", kind: "aggregate", signature: "VARIANCE(expr)", params: ["expr"], doc: "Sample variance of the non-NULL values (same as VAR_SAMP)." },
  { name: "PERCENTILE_CONT", kind: "aggregate", signature: "PERCENTILE_CONT(fraction) WITHIN GROUP (ORDER BY expr)", params: ["fraction"], doc: "Continuous percentile: interpolates between rows (0.5 gives the median)." },
  { name: "PERCENTILE_DISC", kind: "aggregate", signature: "PERCENTILE_DISC(fraction) WITHIN GROUP (ORDER BY expr)", params: ["fraction"], doc: "Discrete percentile: the first value whose position reaches the fraction." },
  { name: "MODE", kind: "aggregate", signature: "MODE() WITHIN GROUP (ORDER BY expr)", params: [], doc: "Most frequent value of expr in each group." },
  { name: "ROW_NUMBER", kind: "window", signature: "ROW_NUMBER() OVER (...)", params: [], doc: "Numbers the rows of each partition 1, 2, 3, ... in the window's ORDER BY order; ties get different numbers." },
  { name: "RANK", kind: "window", signature: "RANK() OVER (...)", params: [], doc: "Rank with gaps: tied rows share a rank and the next rank skips (1, 1, 3)." },
  { name: "DENSE_RANK", kind: "window", signature: "DENSE_RANK() OVER (...)", params: [], doc: "Rank without gaps: tied rows share a rank and the next rank follows (1, 1, 2)." },
  { name: "PERCENT_RANK", kind: "window", signature: "PERCENT_RANK() OVER (...)", params: [], doc: "Relative rank (rank - 1) / (rows - 1), from 0 to 1." },
  { name: "CUME_DIST", kind: "window", signature: "CUME_DIST() OVER (...)", params: [], doc: "Fraction of partition rows ordered before or tied with the current row." },
  { name: "NTILE", kind: "window", signature: "NTILE(buckets) OVER (...)", params: ["buckets"], doc: "Splits each partition into the given number of nearly equal buckets and returns the bucket number." },
  { name: "LAG", kind: "window", signature: "LAG(expr [, offset [, default]]) OVER (...)", params: ["expr", "offset", "default"], doc: "Value of expr from the row offset rows before the current one (default 1); default when there is none." },
  { name: "LEAD", kind: "window", signature: "LEAD(expr [, offset [, default]]) OVER (...)", params: ["expr", "offset", "default"], doc: "Value of expr from the row offset rows after the current one (default 1); default when there is none." },
  { name: "FIRST_VALUE", kind: "window", signature: "FIRST_VALUE(expr) OVER (...)", params: ["expr"], doc: "Value of expr at the first row of the window frame." },
  { name: "LAST_VALUE", kind: "window", signature: "LAST_VALUE(expr) OVER (...)", params: ["expr"], doc: "Value of expr at the last row of the window frame (the default frame ends at the current row)." },
  { name: "NTH_VALUE", kind: "window", signature: "NTH_VALUE(expr, n) OVER (...)", params: ["expr", "n"], doc: "Value of expr at the n-th row of the window frame (counting from 1)." },
  { name: "COALESCE", kind: "scalar", signature: "COALESCE(value, ...)", params: ["value", "..."], doc: "First argument that is not NULL; NULL when all are." },
  { name: "NULLIF", kind: "scalar", signature: "NULLIF(a, b)", params: ["a", "b"], doc: "NULL when a equals b, otherwise a (handy to avoid division by zero)." },
  { name: "GREATEST", kind: "scalar", signature: "GREATEST(value, ...)", params: ["value", "..."], doc: "Largest of the arguments, ignoring NULLs." },
  { name: "LEAST", kind: "scalar", signature: "LEAST(value, ...)", params: ["value", "..."], doc: "Smallest of the arguments, ignoring NULLs." },
  { name: "ROUND", kind: "scalar", signature: "ROUND(numeric [, digits])", params: ["numeric", "digits"], doc: "Rounds to the nearest integer, or to digits decimal places." },
  { name: "TRUNC", kind: "scalar", signature: "TRUNC(numeric [, digits])", params: ["numeric", "digits"], doc: "Cuts off decimals toward zero, keeping digits decimal places." },
  { name: "ABS", kind: "scalar", signature: "ABS(x)", params: ["x"], doc: "Absolute value." },
  { name: "CEIL", kind: "scalar", signature: "CEIL(x)", params: ["x"], doc: "Smallest integer not less than x." },
  { name: "FLOOR", kind: "scalar", signature: "FLOOR(x)", params: ["x"], doc: "Largest integer not greater than x." },
  { name: "POWER", kind: "scalar", signature: "POWER(a, b)", params: ["a", "b"], doc: "a raised to the power b." },
  { name: "SQRT", kind: "scalar", signature: "SQRT(x)", params: ["x"], doc: "Square root." },
  { name: "MOD", kind: "scalar", signature: "MOD(y, x)", params: ["y", "x"], doc: "Remainder of y / x (same as y % x)." },
  { name: "RANDOM", kind: "scalar", signature: "RANDOM()", params: [], doc: "Random value in the range 0 <= x < 1." },
  { name: "LENGTH", kind: "scalar", signature: "LENGTH(text)", params: ["text"], doc: "Number of characters in text." },
  { name: "LOWER", kind: "scalar", signature: "LOWER(text)", params: ["text"], doc: "Text converted to lower case." },
  { name: "UPPER", kind: "scalar", signature: "UPPER(text)", params: ["text"], doc: "Text converted to upper case." },
  { name: "INITCAP", kind: "scalar", signature: "INITCAP(text)", params: ["text"], doc: "Upper-cases the first letter of each word and lower-cases the rest." },
  { name: "TRIM", kind: "scalar", signature: "TRIM(text)", params: ["text"], doc: "Removes spaces from both ends (TRIM(BOTH 'x' FROM text) removes other characters)." },
  { name: "SUBSTRING", kind: "scalar", signature: "SUBSTRING(text FROM start FOR length)", params: ["text", "start", "length"], doc: "Part of text starting at position start (from 1), length characters long.", kwSeps: ["from", "for"] },
  { name: "LEFT", kind: "scalar", signature: "LEFT(text, n)", params: ["text", "n"], doc: "First n characters of text." },
  { name: "RIGHT", kind: "scalar", signature: "RIGHT(text, n)", params: ["text", "n"], doc: "Last n characters of text." },
  { name: "LPAD", kind: "scalar", signature: "LPAD(text, length [, fill])", params: ["text", "length", "fill"], doc: "Pads text on the left with fill (default a space) to the given length." },
  { name: "RPAD", kind: "scalar", signature: "RPAD(text, length [, fill])", params: ["text", "length", "fill"], doc: "Pads text on the right with fill (default a space) to the given length." },
  { name: "CONCAT", kind: "scalar", signature: "CONCAT(value, ...)", params: ["value", "..."], doc: "Joins the arguments as text; NULL arguments are ignored (unlike ||)." },
  { name: "CONCAT_WS", kind: "scalar", signature: "CONCAT_WS(separator, value, ...)", params: ["separator", "value", "..."], doc: "Joins the arguments with separator between them, skipping NULLs." },
  { name: "REPLACE", kind: "scalar", signature: "REPLACE(text, from, to)", params: ["text", "from", "to"], doc: "Replaces every occurrence of from in text with to." },
  { name: "REGEXP_REPLACE", kind: "scalar", signature: "REGEXP_REPLACE(text, pattern, replacement [, flags])", params: ["text", "pattern", "replacement", "flags"], doc: "Replaces the first match of the POSIX regular expression (all matches with flag 'g')." },
  { name: "SPLIT_PART", kind: "scalar", signature: "SPLIT_PART(text, delimiter, n)", params: ["text", "delimiter", "n"], doc: "The n-th field of text split on delimiter (counting from 1)." },
  { name: "STRPOS", kind: "scalar", signature: "STRPOS(text, substring)", params: ["text", "substring"], doc: "Position of substring in text (from 1), 0 when absent." },
  { name: "POSITION", kind: "scalar", signature: "POSITION(substring IN text)", params: ["substring", "text"], doc: "Position of substring in text (from 1), 0 when absent.", kwSeps: ["in"] },
  { name: "EXTRACT", kind: "scalar", signature: "EXTRACT(field FROM source)", params: ["field", "source"], doc: "One field (year, month, dow, epoch, ...) of a date, timestamp or interval, as numeric.", kwSeps: ["from"] },
  { name: "DATE_PART", kind: "scalar", signature: "DATE_PART(field, source)", params: ["field", "source"], doc: "One field ('year', 'month', ...) of a date or timestamp, as double precision." },
  { name: "DATE_TRUNC", kind: "scalar", signature: "DATE_TRUNC(field, source)", params: ["field", "source"], doc: "Rounds a timestamp down to the start of the 'month', 'week', 'day', ... it falls in." },
  { name: "AGE", kind: "scalar", signature: "AGE(timestamp [, timestamp])", params: ["timestamp", "timestamp"], doc: "Interval between two timestamps (or from the timestamp to today) in years, months and days." },
  { name: "MAKE_DATE", kind: "scalar", signature: "MAKE_DATE(year, month, day)", params: ["year", "month", "day"], doc: "Builds a date from year, month and day numbers." },
  { name: "TO_CHAR", kind: "scalar", signature: "TO_CHAR(value, format)", params: ["value", "format"], doc: "Formats a date, timestamp or number as text with a pattern such as 'YYYY-MM'." },
  { name: "TO_DATE", kind: "scalar", signature: "TO_DATE(text, format)", params: ["text", "format"], doc: "Parses text into a date using a pattern such as 'YYYY-MM-DD'." },
  { name: "TO_TIMESTAMP", kind: "scalar", signature: "TO_TIMESTAMP(text, format)", params: ["text", "format"], doc: "Parses text into a timestamp with time zone using a pattern." },
  { name: "NOW", kind: "scalar", signature: "NOW()", params: [], doc: "Start time of the current transaction, with time zone." },
  { name: "GENERATE_SERIES", kind: "scalar", signature: "GENERATE_SERIES(start, stop [, step])", params: ["start", "stop", "step"], doc: "Set-returning: one row per value from start to stop by step (numbers or timestamps)." },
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
export const FRAME_WORDS = ["PARTITION BY", "ORDER BY", "ROWS BETWEEN", "RANGE BETWEEN", "GROUPS BETWEEN", "UNBOUNDED PRECEDING", "CURRENT ROW", "UNBOUNDED FOLLOWING", "EXCLUDE CURRENT ROW", "EXCLUDE GROUP", "EXCLUDE TIES", "EXCLUDE NO OTHERS"];

/** Words that may follow `BETWEEN` (or `AND`) inside a window frame: the frame bounds. */
export const FRAME_BOUNDS = ["UNBOUNDED PRECEDING", "CURRENT ROW", "UNBOUNDED FOLLOWING", "AND"];

/** Type names offered after `::` and in `CAST(... AS`: the common built-in PostgreSQL types (chapter 8). */
export const CAST_TYPES = [
  "INTEGER", "BIGINT", "SMALLINT", "NUMERIC", "DECIMAL", "REAL", "DOUBLE PRECISION", "TEXT", "VARCHAR", "CHAR", "BOOLEAN", "DATE", "TIME",
  "TIMESTAMP", "TIMESTAMPTZ", "INTERVAL", "JSON", "JSONB", "UUID", "BYTEA",
];

/** Binary operators offered after an operand in an expression (PostgreSQL chapter 9). */
export const PG_OPERATORS: { op: string; doc: string }[] = [
  { op: "=", doc: "equal" }, { op: "<>", doc: "not equal" }, { op: "<", doc: "less than" }, { op: "<=", doc: "less than or equal" },
  { op: ">", doc: "greater than" }, { op: ">=", doc: "greater than or equal" }, { op: "||", doc: "text concatenation (NULL if either side is NULL)" },
];

/** A function by name (case-insensitive), or undefined for names PostgreSQL does not define here (user functions are not guessed). */
export function findFunction(name: string): FnInfo | undefined {
  const up = name.toUpperCase();
  return PG_FUNCTIONS.find((f) => f.name === up);
}
