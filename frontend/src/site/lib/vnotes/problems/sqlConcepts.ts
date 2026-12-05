/**
 * SQL concept glossary for problem notes: one authored PostgreSQL definition per construct, and the rules that map the
 * free-text `concepts` labels of the question bank (246 distinct strings, e.g. "INNER JOIN (multi-table)", "SUM/AVG") to them.
 * A label that matches no rule is shown as-is under "also practised" (never given an invented definition).
 */
import type { Tone } from "../types";

export interface SqlConcept { key: string; term: string; md: string; tone: Tone }

const C = (key: string, term: string, md: string, tone: Tone = "definition"): SqlConcept => ({ key, term, md, tone });

export const SQL_CONCEPTS: Record<string, SqlConcept> = Object.fromEntries(
  [
    C("inner-join", "INNER JOIN", "Pairs rows of two tables where the `ON` condition is true; rows without a partner on either side are dropped."),
    C("left-join", "LEFT JOIN", "Keeps every row of the left table; where no right row matches, the right side's columns are `NULL`."),
    C("right-join", "RIGHT JOIN", "Mirror of `LEFT JOIN`: keeps every row of the right table, `NULL`-padding the left side when nothing matches."),
    C("full-join", "FULL OUTER JOIN", "Keeps unmatched rows from both sides: matched pairs, plus left-only and right-only rows padded with `NULL`."),
    C("cross-join", "CROSS JOIN", "Cartesian product: every row of one table paired with every row of the other (n × m rows); no `ON` clause."),
    C("lateral", "LATERAL", "A subquery in `FROM` that may reference columns of tables listed before it, so it runs once per outer row.", "advanced"),
    C("self-join", "Self join", "A table joined to itself under two aliases, e.g. employee and manager rows both from `employees`."),
    C("pair-dedupe", "Pair de-duplication (`a.id < b.id`)", "In a self join, keeping only pairs where the first id is smaller drops self-pairs and the mirrored (B, A) copy of each (A, B)."),
    C("where", "WHERE", "Filters individual rows before any grouping; it cannot use aggregate functions."),
    C("group-by", "GROUP BY", "Collapses rows into one row per distinct value of the grouping columns; every other selected column must be aggregated."),
    C("multi-level-agg", "Two-level aggregation", "Aggregate to an intermediate grain first (e.g. per order or per customer), then aggregate those results again.", "advanced"),
    C("having", "HAVING", "Filters groups after `GROUP BY`; unlike `WHERE` it can test aggregates such as `COUNT(*) > 5`."),
    C("aggregates", "Aggregate functions", "`SUM`, `AVG`, `COUNT`, `MIN`, `MAX` reduce many rows to one value per group; all except `COUNT(*)` ignore `NULL`s."),
    C("count-distinct", "COUNT(DISTINCT …)", "Counts the different non-`NULL` values in a group, so repeated values (e.g. the same order on many lines) count once."),
    C("conditional-agg", "Conditional aggregation", "An aggregate over only some rows of the group: `COUNT(*) FILTER (WHERE …)` or `SUM(CASE WHEN … THEN 1 ELSE 0 END)`; also how a pivot is written."),
    C("cte", "CTE (WITH)", "A named subquery declared before the main query with `WITH name AS (…)`; later CTEs and the main query read it like a table.", "advanced"),
    C("recursive-cte", "WITH RECURSIVE", "A CTE with an anchor query and a recursive member joined by `UNION ALL`; it repeats until the recursive member returns no rows.", "advanced"),
    C("data-modifying-cte", "Data-modifying CTE", "`INSERT`/`UPDATE`/`DELETE … RETURNING` inside `WITH`; the returned rows can feed later CTEs in the same statement.", "advanced"),
    C("scalar-subquery", "Scalar subquery", "A subquery that returns exactly one value (one row, one column), usable wherever a single value is expected, e.g. `x > (SELECT AVG(…) …)`.", "advanced"),
    C("subquery", "Subquery", "A `SELECT` nested inside another statement, in `FROM`, `WHERE` (`IN`, comparisons) or the select list.", "advanced"),
    C("correlated-subquery", "Correlated subquery", "A subquery that references a column of the outer query, so it is evaluated for each outer row.", "advanced"),
    C("exists", "EXISTS / NOT EXISTS", "Tests whether a (usually correlated) subquery returns any row; `NOT EXISTS` is the safe anti-join.", "advanced"),
    C("anti-join", "Anti-join", "Rows of one table with no match in another: `LEFT JOIN … WHERE right.key IS NULL` or `NOT EXISTS`."),
    C("not-in-null", "NOT IN and NULL", "`x NOT IN (subquery)` is never true when the subquery returns a `NULL`, so it can silently return no rows; prefer `NOT EXISTS`.", "warning"),
    C("window", "Window function", "A function computed over a set of related rows (`OVER (…)`) that keeps every input row, unlike `GROUP BY`.", "advanced"),
    C("ranking", "Ranking functions", "`ROW_NUMBER` (1,2,3 always), `RANK` (ties share, gaps follow), `DENSE_RANK` (ties share, no gaps), `NTILE(n)` buckets, `PERCENT_RANK`/`CUME_DIST` relative position.", "advanced"),
    C("partition-by", "PARTITION BY", "Splits the rows a window function sees into independent groups, e.g. one ranking per category.", "advanced"),
    C("window-frame", "Window frame (ROWS BETWEEN)", "Which rows around the current one an aggregate window uses, e.g. `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW`. With `ORDER BY` the default is `RANGE … CURRENT ROW`, which includes peers.", "advanced"),
    C("lag-lead", "LAG / LEAD", "Read a value from the previous (`LAG`) or next (`LEAD`) row of the window's order; `NULL` when there is none.", "advanced"),
    C("first-last-value", "FIRST_VALUE / LAST_VALUE", "First or last value in the window frame; `LAST_VALUE` needs a frame that reaches the end (`… UNBOUNDED FOLLOWING`).", "advanced"),
    C("running-sum", "Running total", "`SUM(x) OVER (ORDER BY …)` accumulates values row by row; `SUM(x) OVER ()` gives the grand total on every row.", "advanced"),
    C("named-window", "Named WINDOW", "`WINDOW w AS (…)` defines a window once; several functions reuse it with `OVER w`.", "advanced"),
    C("coalesce", "COALESCE", "Returns its first non-`NULL` argument, e.g. `COALESCE(total, 0)` shows 0 instead of `NULL`."),
    C("nullif", "NULLIF", "`NULLIF(a, b)` is `NULL` when `a = b`, else `a`; dividing by `NULLIF(x, 0)` avoids division-by-zero errors."),
    C("null-handling", "NULL handling", "`NULL` means unknown: comparisons with it are unknown (not true), so test it with `IS NULL` / `IS NOT NULL`."),
    C("nulls-order", "NULLS FIRST / LAST", "Where `NULL`s go in a sort; PostgreSQL puts them last in ascending and first in descending order by default."),
    C("case", "CASE", "`CASE WHEN cond THEN value … ELSE value END` returns the value of the first true condition, so the order of the `WHEN`s matters."),
    C("cast", "ROUND / casts", "`ROUND(x, 2)` needs a `numeric` argument in PostgreSQL, so `double precision` or `real` values are cast first with `::numeric`."),
    C("concat", "String concatenation", "`a || b` returns `NULL` if any part is `NULL`; `CONCAT(a, b)` treats `NULL` as an empty string."),
    C("union", "UNION", "Stacks the rows of two queries with the same number of columns and removes duplicate rows.", "advanced"),
    C("union-all", "UNION ALL", "Stacks the rows of two queries and keeps duplicates (faster: no de-duplication).", "advanced"),
    C("intersect-except", "INTERSECT / EXCEPT", "`INTERSECT` keeps rows found in both queries; `EXCEPT` keeps rows of the first query not in the second. `INTERSECT` binds tighter than `UNION`/`EXCEPT`.", "advanced"),
    C("set-ops", "Set operators", "Combine whole result sets row-wise; the column count and compatible types must match, and names come from the first query.", "advanced"),
    C("order-by", "ORDER BY", "Sorts the final rows; without it the row order is not guaranteed."),
    C("limit", "LIMIT", "Returns at most n rows after sorting; without `ORDER BY` which rows you get is arbitrary."),
    C("distinct", "DISTINCT", "Removes duplicate rows from the result (all selected columns must be equal)."),
    C("ties", "Tie handling", "When several rows share the top value, a tie-safe query returns all of them (compare with `MAX`, or use `RANK`/`DENSE_RANK`) instead of `LIMIT 1`."),
    C("top-n-group", "Top-N per group", "Rank rows inside each group with a window function, then keep rank ≤ N in an outer query."),
    C("date-trunc", "DATE_TRUNC", "`DATE_TRUNC('month', ts)` rounds a timestamp down to the start of the unit (week, month, quarter, year)."),
    C("extract", "EXTRACT", "`EXTRACT(field FROM value)` returns one part of a date, timestamp or interval, e.g. `YEAR`, `QUARTER`, `ISODOW`."),
    C("date-arith", "Date arithmetic", "`date - date` gives an integer number of days; `date ± integer` shifts by days; `INTERVAL '6 months'` and `AGE()` work with calendar units."),
    C("generate-series", "GENERATE_SERIES", "Produces a series of numbers or dates (a calendar) to `LEFT JOIN` facts onto, so empty periods still appear."),
    C("string-fns", "String functions", "PostgreSQL text functions such as `UPPER`, `LOWER`, `LEFT`, `LENGTH`, `TRIM`, `REPLACE`, `SUBSTRING`, `POSITION`, `SPLIT_PART`, `TO_CHAR`."),
    C("pattern-match", "Pattern matching", "`LIKE` (case-sensitive) and `ILIKE` (case-insensitive) with `%` = any text and `_` = one character; `~` matches a POSIX regular expression."),
    C("string-agg", "STRING_AGG", "Concatenates the values of a group into one text with a separator; `ORDER BY` inside the call fixes the order."),
    C("arrays", "Arrays and UNNEST", "`REGEXP_SPLIT_TO_ARRAY` builds an array, `ARRAY_LENGTH(arr, 1)` counts its items, `UNNEST` turns it back into rows.", "advanced"),
    C("percentile", "PERCENTILE_CONT … WITHIN GROUP", "Ordered-set aggregate: `PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY x)` is the interpolated median.", "advanced"),
    C("insert", "INSERT", "Adds rows: `INSERT INTO t (cols) VALUES (…), (…)` or `INSERT … SELECT`; omitted columns take their defaults (e.g. `SERIAL`)."),
    C("update", "UPDATE", "Changes column values of the rows matched by `WHERE`; `UPDATE … FROM` joins other tables to choose rows and values."),
    C("delete", "DELETE", "Removes the rows matched by `WHERE` (all rows when there is no `WHERE`)."),
    C("returning", "RETURNING", "PostgreSQL clause that makes `INSERT`/`UPDATE`/`DELETE` return the affected rows, like a `SELECT`."),
    C("upsert", "INSERT … ON CONFLICT", "Upsert: on a unique-key conflict either `DO NOTHING` or `DO UPDATE SET col = EXCLUDED.col` (`EXCLUDED` is the row that was proposed).", "advanced"),
    C("ddl", "DDL (CREATE / ALTER TABLE)", "Statements that define structure: `CREATE TABLE … AS SELECT`, `ALTER TABLE … ADD COLUMN`, constraints such as `PRIMARY KEY`, `NOT NULL`, `CHECK`."),
    C("sargable", "Sargable predicate", "A filter written on the bare column (e.g. `order_date >= '1997-01-01' AND order_date < '1997-04-01'`) so an index on it can be used.", "advanced"),
    C("gaps-islands", "Gaps and islands", "Mark where a new run starts (with `LAG`), then a running `SUM` of those flags gives each run (island) its own id.", "advanced"),
    C("percent-total", "Share of total", "A row's value divided by a total over all rows, often `SUM(x) OVER ()`, times 100 for a percentage."),
    C("system-cols", "System catalogs and columns", "PostgreSQL internals such as `xmax` (0 for a freshly inserted row version) or the `pg_constraint` catalog; useful for checks, not for business logic.", "advanced"),
  ].map((c) => [c.key, c]),
);

/** Ordered rules: concept label (lower case) → glossary keys. Several rules may match one label. */
const RULES: [RegExp, string[]][] = [
  [/cross join lateral|lateral/, ["lateral"]],
  [/self join|self-join|^self join/, ["self-join"]],
  [/duplicate-pair|pair generation|a < b|id < id/, ["pair-dedupe"]],
  [/full outer join/, ["full-join"]],
  [/right join/, ["right-join"]],
  [/left join/, ["left-join"]],
  [/cross join(?! lateral)|cartesian|no on clause/, ["cross-join"]],
  [/inner join|^join$|^join condition|point-in-time join/, ["inner-join"]],
  [/with recursive|anchor \+ recursive|^depth$|path building/, ["recursive-cte"]],
  [/data-modifying cte/, ["data-modifying-cte"]],
  [/\bcte\b|multi-step cte|cte pipeline/, ["cte"]],
  [/correlated subquery|correlated subquery in from/, ["correlated-subquery"]],
  [/scalar subquery|cross join \(implicit, scalar\)/, ["scalar-subquery"]],
  [/^subquery|subquery \(non-correlated\)|in subquery/, ["subquery"]],
  [/not exists|^exists|universal quantification/, ["exists"]],
  [/anti-join/, ["anti-join"]],
  [/not in null/, ["not-in-null"]],
  [/two-level group by|group by \(two levels\)|multi-level aggregation|compare-to-peer-group|derived metric/, ["multi-level-agg"]],
  [/group by|^aggregation$|aggregating deleted/, ["group-by"]],
  [/having|multiple aggregate conditions/, ["having"]],
  [/count ?\(?distinct/, ["count-distinct"]],
  [/count filter|sum filter|sum\(case\)|conditional aggregation|^pivot$/, ["conditional-agg"]],
  [/^(sum|avg|count|min|max)$|sum\/|count\/|aggregate|^aggregates|^avg$|mean vs median/, ["aggregates"]],
  [/percent_rank|cume_dist|^rank$|dense_rank|row_number|ntile|window functions \(rank\)|bucketing/, ["ranking"]],
  [/partition by/, ["partition-by"]],
  [/rows between|window frame|rows frame/, ["window-frame"]],
  [/\blag\b|\blead\b/, ["lag-lead"]],
  [/first_value|last_value/, ["first-last-value"]],
  [/running sum|sum\(\) over \(order by|sum over|window sum/, ["running-sum"]],
  [/avg over|avg\(\) over|sum\(\) over \(\)|window functions/, ["window"]],
  [/named window/, ["named-window"]],
  [/coalesce/, ["coalesce"]],
  [/nullif|safe division/, ["nullif"]],
  [/null handling|null filtering|null exclusion|null grouping|^not null$/, ["null-handling"]],
  [/nulls first|order by with nulls/, ["nulls-order"]],
  [/case|when order|^else$|segmentation|custom sort/, ["case"]],
  [/round|cast|::numeric|real precision/, ["cast"]],
  [/concat|\|\|/, ["concat"]],
  [/union all/, ["union-all"]],
  [/^union(?! all)|union \(three-way\)/, ["union"]],
  [/intersect|except|operator precedence/, ["intersect-except"]],
  [/set operators|deduplication across multiple sources|literal string columns/, ["set-ops"]],
  [/order by|tie-breakers|tie-breaking/, ["order-by"]],
  [/limit/, ["limit"]],
  [/^distinct/, ["distinct"]],
  [/tie handling|^ties$|tie-safe|nth highest/, ["ties"]],
  [/top-1 per group|top-n per group/, ["top-n-group"]],
  [/date_trunc/, ["date-trunc"]],
  [/extract/, ["extract"]],
  [/date subtraction|date ± integer|date arithmetic|^interval$|age\(\)|fixed reference date|month-end dates/, ["date-arith"]],
  [/generate_series/, ["generate-series"]],
  [/string_agg/, ["string-agg"]],
  [/like|wildcards|regex match/, ["pattern-match"]],
  [/regexp_split_to_array|array_length|unnest/, ["arrays"]],
  [/^(upper|lower|left|length|char_length|trim|replace|substring|position|split_part|to_char)$|delimiter counting/, ["string-fns"]],
  [/percentile_cont|within group/, ["percentile"]],
  [/^insert|multi-row values|serial default/, ["insert"]],
  [/^update|set expression/, ["update"]],
  [/^delete/, ["delete"]],
  [/returning/, ["returning"]],
  [/on conflict|do update|excluded/, ["upsert"]],
  [/create table as|alter table|check constraint|primary key via alter|query the new table/, ["ddl"]],
  [/sargable/, ["sargable"]],
  [/gaps and islands|running sum as a group id|running sum of flags/, ["gaps-islands"]],
  [/percent of total|pareto|percentages|percentage calculation|percent change/, ["percent-total"]],
  [/xmax|pg_constraint/, ["system-cols"]],
  [/^where$|boolean expression|^comparison$|^or$/, ["where"]],
];

/** Glossary keys for one concept label (may be empty). */
export function conceptKeys(label: string): string[] {
  const l = label.toLowerCase().trim();
  const keys: string[] = [];
  for (const [re, ks] of RULES) if (re.test(l)) for (const k of ks) if (!keys.includes(k)) keys.push(k);
  return keys;
}

/** Concepts of a question → glossary entries (each once, in first-mention order) and the labels nothing matched. */
export function conceptGlossary(labels: string[]): { entries: { concept: SqlConcept; labels: string[] }[]; unmatched: string[] } {
  const byKey = new Map<string, string[]>();
  const unmatched: string[] = [];
  for (const label of labels) {
    const ks = conceptKeys(label);
    if (!ks.length) unmatched.push(label);
    for (const k of ks) byKey.set(k, [...(byKey.get(k) ?? []), label]);
  }
  return { entries: [...byKey].map(([k, ls]) => ({ concept: SQL_CONCEPTS[k], labels: ls })), unmatched };
}
